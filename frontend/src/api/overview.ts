import { MODULE_CATALOG, MODULE_CATALOG_BY_KEY } from '@/data/module-catalog'
import { allRows, reloadRows } from '@/data/local-store'
import type { EntryRow, OverviewResult } from '@/data/types'

/**
 * 运营概览专用的轻量读数：只依赖模块目录与本地存储，
 * 不引入完整模块元数据、各模块动作/校验领域逻辑，保证打开概览时首包尽量小。
 * 统计口径与工作台一致：pending / abnormal 直接取记录上的流转标记，
 * 一条记录可以同时计入「待处理」和「异常量」（例如样例第 2 条）。
 */
export function computeOverview(rows: Record<string, EntryRow[]>): OverviewResult {
  const modules = MODULE_CATALOG.map((meta) => {
    const entries = rows[meta.key] ?? []
    return {
      key: meta.key,
      name: meta.name,
      created: entries.length,
      pending: entries.filter((row) => row.pending).length,
      abnormal: entries.filter((row) => row.abnormal).length,
    }
  })
  const cards = [
    { label: '业务模块', value: modules.length },
    { label: '登记总量', value: modules.reduce((sum, item) => sum + item.created, 0) },
    { label: '待处理', value: modules.reduce((sum, item) => sum + item.pending, 0) },
    { label: '异常量', value: modules.reduce((sum, item) => sum + item.abnormal, 0) },
  ]
  return { cards, modules }
}

export function loadOverview(): OverviewResult {
  return computeOverview(allRows())
}

/** 强制绕过内存缓存，读取其他标签页可能刚写入的最新数据。 */
export function loadOverviewFresh(): OverviewResult {
  return computeOverview(reloadRows())
}

export type ScopeCounts = {
  key: string
  name: string
  created: number
  pending: number
  abnormal: number
}

export function countScope(rows: EntryRow[], key: string, name: string): ScopeCounts {
  return {
    key,
    name,
    created: rows.length,
    pending: rows.filter((row) => row.pending).length,
    abnormal: rows.filter((row) => row.abnormal).length,
  }
}

/** 稳定的 32 位指纹：同一批行（含字段顺序无关的键排序）得到同一哈希。 */
export function fingerprintRows(rowsByModule: Record<string, EntryRow[]>): string {
  const canonical = stableStringify(rowsByModule)
  let hash = 0x811c9dc5
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const keys = Object.keys(record).sort()
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`
  }
  if (typeof value === 'string') return JSON.stringify(value)
  return String(value)
}

export function moduleNameOf(key: string): string {
  return MODULE_CATALOG_BY_KEY.get(key)?.name ?? key
}
