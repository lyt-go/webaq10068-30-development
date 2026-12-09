import { MODULES, MODULE_BY_KEY } from '@/data/modules'
import { allRows, reloadRows } from '@/data/local-store'
import { buildCsv, downloadTextFile } from '@/data/csv'
import type { EntryRow, OverviewResult } from '@/data/types'
import {
  computeOverview,
  countScope,
  fingerprintRows,
  moduleNameOf,
  type ScopeCounts,
} from './overview'

// 交班轮次持久化：每一轮都保存核对过的版本快照（统计 + 同版 CSV 清单）。
const HANDOVER_STORAGE_KEY = 'script-guard-desk:handovers:v1'

export const SCOPE_ALL = 'all'

export type HandoverStatus = 'reviewing' | 'paused' | 'issued' | 'received'

/** 一个交班版本：某次核对时的全部数字与清单内容，之后只读、不可变。 */
export type HandoverVersion = {
  id: string
  seq: number
  label: string
  capturedAt: number
  fingerprint: string
  overview: OverviewResult
  scope: ScopeCounts
  /** 范围内每个模块的清单文件；统计与 CSV 来自同一份行快照。 */
  files: ManifestFile[]
  /** 行的深拷贝，供新旧版本差异比对；绝不回写到工作台数据。 */
  rows: Record<string, EntryRow[]>
}

export type ManifestFile = {
  moduleKey: string
  moduleName: string
  columns: string[]
  csv: string
  rowCount: number
}

export type StatsChange = {
  moduleKey: string
  moduleName: string
  field: 'created' | 'pending' | 'abnormal'
  fieldLabel: string
  oldValue: number
  nextValue: number
}

export type RowChange = {
  moduleKey: string
  moduleName: string
  id: number
  field: string
  fieldLabel: string
  oldValue: string
  nextValue: string
}

export type VersionDiff = {
  baselineVersionId: string
  currentVersionId: string
  drift: boolean
  statsChanges: StatsChange[]
  rowChanges: RowChange[]
  changedModuleKeys: string[]
}

/** 一轮交班：可经历「核对旧版 → 发现差异 → 按旧版签发 / 暂停重核新版 → 签发 → 接班接收」。 */
export type HandoverRound = {
  id: string
  scopeKey: string
  scopeName: string
  status: HandoverStatus
  createdAt: number
  updatedAt: number
  versions: HandoverVersion[]
  /** 交班人最近一次核对并认可的版本（提交时默认签发这一版）。 */
  baselineVersionId: string
  /** 唯一的正式签发结果；签发一次只允许一份。 */
  issuedVersionId: string | null
  issuedAt: number | null
  receivedAt: number | null
  receiver: string | null
}

type HandoverStore = { rounds: HandoverRound[] }

let roundCache: HandoverRound[] | null = null

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function readRounds(): HandoverRound[] {
  if (typeof window === 'undefined' || !window.localStorage) return []
  const raw = window.localStorage.getItem(HANDOVER_STORAGE_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as HandoverStore | HandoverRound[]
    const list = Array.isArray(parsed) ? parsed : parsed.rounds ?? []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function writeRounds(rounds: HandoverRound[]): void {
  roundCache = rounds
  if (typeof window !== 'undefined' && window.localStorage) {
    const store: HandoverStore = { rounds }
    window.localStorage.setItem(HANDOVER_STORAGE_KEY, JSON.stringify(store))
  }
}

export function listRounds(): HandoverRound[] {
  if (roundCache === null) roundCache = readRounds()
  return clone(roundCache)
}

export function getRound(id: string): HandoverRound | null {
  return listRounds().find((round) => round.id === id) ?? null
}

/** 其他标签页签发/接收后，本页可立即看到最新轮次。 */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === HANDOVER_STORAGE_KEY) roundCache = null
  })
}

function makeRoundId(now: number): string {
  const date = new Date(now)
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `HB-${ymd}-${rand}`
}

function versionId(roundId: string, seq: number): string {
  return `${roundId}-V${seq}`
}

const FLAG_FIELD_LABEL: Record<string, string> = {
  status: '当前状态',
  pending: '待处理标记',
  abnormal: '异常标记',
}

function rowsOfScope(scopeKey: string, source: Record<string, EntryRow[]>): Record<string, EntryRow[]> {
  const keys = scopeKey === SCOPE_ALL ? MODULES.map((meta) => meta.key) : [scopeKey]
  const result: Record<string, EntryRow[]> = {}
  for (const key of keys) {
    // 深拷贝：快照与工作台后续流转彻底脱钩。
    result[key] = clone(source[key] ?? [])
  }
  return result
}

function buildFiles(scopeRows: Record<string, EntryRow[]>): ManifestFile[] {
  const files: ManifestFile[] = []
  for (const [key, rows] of Object.entries(scopeRows)) {
    const meta = MODULE_BY_KEY.get(key)
    if (!meta) continue
    const columns = ['id', ...meta.fields, 'status']
    files.push({
      moduleKey: key,
      moduleName: meta.name,
      columns,
      csv: buildCsv(columns, rows),
      rowCount: rows.length,
    })
  }
  return files
}

/**
 * 抓取某交班范围在「此刻」的一个完整版本：
 * 统计数字与 CSV 清单由同一份行快照计算，保证同版。
 * fresh=true 时先绕过本地缓存重读 localStorage（跨标签页撤回后必须拿到新数据）。
 */
export function captureVersion(
  scopeKey: string,
  seq: number,
  roundId?: string,
  fresh = true,
): HandoverVersion {
  const source = fresh ? reloadRows() : allRows()
  const scopeRows = rowsOfScope(scopeKey, source)
  const overview = computeOverview(source)
  const files = buildFiles(scopeRows)
  let scope: ScopeCounts
  if (scopeKey === SCOPE_ALL) {
    const all = Object.values(scopeRows).flat()
    scope = countScope(all, SCOPE_ALL, '全部模块（运营概览）')
  } else {
    scope = countScope(scopeRows[scopeKey] ?? [], scopeKey, moduleNameOf(scopeKey))
  }
  const id = roundId ? versionId(roundId, seq) : `TMP-V${seq}-${fingerprintRows(scopeRows)}`
  return {
    id,
    seq,
    label: `核对版本 V${seq}`,
    capturedAt: Date.now(),
    fingerprint: fingerprintRows(scopeRows),
    overview,
    scope,
    files,
    rows: scopeRows,
  }
}

/** 新建一轮交班并完成第一次核对（旧版 V1）。 */
export function createRound(scopeKey: string): HandoverRound {
  const validScope = scopeKey === SCOPE_ALL || MODULE_BY_KEY.has(scopeKey) ? scopeKey : 'filtr'
  const now = Date.now()
  const roundId = makeRoundId(now)
  const first = captureVersion(validScope, 1, roundId)
  const round: HandoverRound = {
    id: roundId,
    scopeKey: validScope,
    scopeName: validScope === SCOPE_ALL ? '全部模块（运营概览）' : moduleNameOf(validScope),
    status: 'reviewing',
    createdAt: now,
    updatedAt: now,
    versions: [first],
    baselineVersionId: first.id,
    issuedVersionId: null,
    issuedAt: null,
    receivedAt: null,
    receiver: null,
  }
  const rounds = listRounds()
  rounds.push(round)
  writeRounds(rounds)
  return clone(round)
}

function mutateRound(id: string, mutate: (round: HandoverRound) => void): HandoverRound | null {
  const rounds = readRounds()
  const round = rounds.find((item) => item.id === id)
  if (!round) return null
  mutate(round)
  round.updatedAt = Date.now()
  writeRounds(rounds)
  return clone(round)
}

/** 暂停本轮：保留旧版与差异，等待交班人核对新一版；此时接班入口不能接收。 */
export function pauseRound(id: string): HandoverRound | null {
  return mutateRound(id, (round) => {
    if (round.status === 'issued' || round.status === 'received') return
    round.status = 'paused'
  })
}

/** 重新核对最新数字，追加 V2 并把认可版本切到新版（旧版仍可查询）。 */
export function recheckRound(id: string): HandoverRound | null {
  return mutateRound(id, (round) => {
    if (round.status === 'issued' || round.status === 'received') return
    const nextSeq = round.versions.length + 1
    const version = captureVersion(round.scopeKey, nextSeq, round.id)
    round.versions.push(version)
    round.baselineVersionId = version.id
    round.status = 'reviewing'
  })
}

/**
 * 正式签发：一轮只能有一份正式结果。
 * 已签发/已接收的轮次再次调用直接返回原轮次，不会产生第二份结果。
 */
export function issueRound(id: string, versionId?: string): HandoverRound | null {
  return mutateRound(id, (round) => {
    if (round.status === 'issued' || round.status === 'received') return
    const targetId = versionId && round.versions.some((v) => v.id === versionId)
      ? versionId
      : round.baselineVersionId
    round.issuedVersionId = targetId
    round.issuedAt = Date.now()
    round.status = 'issued'
  })
}

/** 接班人接收已签发的轮次；未签发（核对中/已暂停）的轮次不能接收。 */
export function receiveRound(id: string, receiverName = '接班人'): HandoverRound | null {
  return mutateRound(id, (round) => {
    if (round.status !== 'issued') return
    round.status = 'received'
    round.receivedAt = Date.now()
    round.receiver = receiverName.trim() || '接班人'
  })
}

export function issuedVersion(round: HandoverRound): HandoverVersion | null {
  return round.versions.find((version) => version.id === round.issuedVersionId) ?? null
}

export function baselineVersion(round: HandoverRound): HandoverVersion | null {
  return round.versions.find((version) => version.id === round.baselineVersionId) ?? null
}

/** 用当前最新数据生成一个临时版本，与交班人已核对的基线版本比对。 */
export function diffAgainstBaseline(round: HandoverRound): { current: HandoverVersion; diff: VersionDiff } {
  const baseline = baselineVersion(round) ?? round.versions[0]
  const current = captureVersion(round.scopeKey, round.versions.length + 1, round.id)
  const diff = diffVersions(baseline, current)
  return { current, diff }
}

export function diffVersions(baseline: HandoverVersion, current: HandoverVersion): VersionDiff {
  const statsChanges: StatsChange[] = []
  const rowChanges: RowChange[] = []
  const moduleKeys = new Set<string>([
    ...Object.keys(baseline.rows),
    ...Object.keys(current.rows),
  ])

  for (const key of moduleKeys) {
    const oldRows = baseline.rows[key] ?? []
    const nextRows = current.rows[key] ?? []
    const meta = MODULE_BY_KEY.get(key)
    const oldCounts = countsOf(oldRows)
    const nextCounts = countsOf(nextRows)
    for (const field of ['created', 'pending', 'abnormal'] as const) {
      if (oldCounts[field] !== nextCounts[field]) {
        statsChanges.push({
          moduleKey: key,
          moduleName: meta?.name ?? key,
          field,
          fieldLabel: field === 'created' ? '记录总数' : field === 'pending' ? '待处理' : '异常量',
          oldValue: oldCounts[field],
          nextValue: nextCounts[field],
        })
      }
    }

    const oldById = new Map(oldRows.map((row) => [Number(row.id), row]))
    const nextById = new Map(nextRows.map((row) => [Number(row.id), row]))
    for (const [idText, nextRow] of nextById) {
      const id = Number(idText)
      const oldRow = oldById.get(id)
      if (!oldRow) {
        rowChanges.push({ moduleKey: key, moduleName: meta?.name ?? key, id, field: '__added__', fieldLabel: '新增记录', oldValue: '—', nextValue: String(nextRow.status ?? '') })
        continue
      }
      const comparedFields = new Set([
        'status',
        'pending',
        'abnormal',
        ...(meta?.fields ?? []),
      ])
      for (const field of comparedFields) {
        const oldValue = displayValue(oldRow[field])
        const nextValue = displayValue(nextRow[field])
        if (oldValue !== nextValue) {
          rowChanges.push({
            moduleKey: key,
            moduleName: meta?.name ?? key,
            id,
            field,
            fieldLabel: FLAG_FIELD_LABEL[field] ?? field,
            oldValue,
            nextValue,
          })
        }
      }
    }
    for (const [idText] of oldById) {
      if (!nextById.has(Number(idText))) {
        rowChanges.push({ moduleKey: key, moduleName: meta?.name ?? key, id: Number(idText), field: '__removed__', fieldLabel: '删除记录', oldValue: '存在', nextValue: '—' })
      }
    }
  }

  return {
    baselineVersionId: baseline.id,
    currentVersionId: current.id,
    drift: baseline.fingerprint !== current.fingerprint,
    statsChanges,
    rowChanges,
    changedModuleKeys: [...new Set([
      ...statsChanges.map((item) => item.moduleKey),
      ...rowChanges.map((item) => item.moduleKey),
    ])],
  }
}

function countsOf(rows: EntryRow[]): { created: number; pending: number; abnormal: number } {
  return {
    created: rows.length,
    pending: rows.filter((row) => row.pending).length,
    abnormal: rows.filter((row) => row.abnormal).length,
  }
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  return String(value)
}

/** 下载某一轮正式签发版本里的某一份清单（内容就是签发时冻结的 CSV）。 */
export function downloadRoundFile(roundId: string, moduleKey?: string): void {
  const round = getRound(roundId)
  if (!round || !round.issuedVersionId) {
    throw new Error('这一轮还没有正式签发，不能下载正式清单')
  }
  const version = issuedVersion(round)
  if (!version) throw new Error('找不到签发版本的清单快照')
  const file = moduleKey
    ? version.files.find((item) => item.moduleKey === moduleKey)
    : version.files[0]
  if (!file) throw new Error('该交班范围没有可下载的清单')
  const filename = `handover-${round.id}-${file.moduleKey}.csv`
  downloadTextFile(filename, file.csv)
}

/** 下载某个核对版本的清单（交班台核对用，不代表正式结果）。 */
export function downloadVersionFile(roundId: string, versionId: string, moduleKey?: string): void {
  const round = getRound(roundId)
  const version = round?.versions.find((item) => item.id === versionId)
  if (!round || !version) throw new Error('找不到该核对版本')
  const file = moduleKey ? version.files.find((item) => item.moduleKey === moduleKey) : version.files[0]
  if (!file) throw new Error('该版本没有清单文件')
  downloadTextFile(`handover-check-${round.id}-${version.seq}-${file.moduleKey}.csv`, file.csv)
}

export function handoverStorageKey(): string {
  return HANDOVER_STORAGE_KEY
}
