<template>
  <section class="page" data-testid="handover-page">
    <header class="page-head">
      <div>
        <h2>交班签发</h2>
        <p class="page-desc">
          先在运营概览核对各模块的待处理、异常量口径，再为同一交班范围签发与数字同版的 CSV 清单；
          其他标签页若在核对后撤回记录，可按原核对版签发，也可暂停比对、重新核对新版后再签发。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" data-testid="ho-goto-receive-top" to="/receive">前往接班入口</RouterLink>
      </div>
    </header>

    <!-- 第一步：选择交班范围并完成第一次核对 -->
    <div class="ho-setup card-panel" data-testid="ho-setup">
      <h3>1. 选择交班范围并核对当前数字</h3>
      <div class="ho-scope-row">
        <label class="ho-scope-field">
          <span>交班范围</span>
          <select v-if="!round" v-model="scopeKey" class="ho-select" data-testid="ho-scope">
            <option :value="SCOPE_ALL">全部模块（运营概览汇总）</option>
            <option v-for="meta in MODULES" :key="meta.key" :value="meta.key">{{ meta.name }}</option>
          </select>
          <strong v-else class="ho-scope-current" data-testid="ho-scope-current">{{ round.scopeName }}</strong>
        </label>
        <button v-if="!round" class="btn primary" data-testid="ho-check" type="button" :disabled="busy" @click="startCheck">
          {{ busy ? '核对中…' : '核对当前数字，建立交班轮次' }}
        </button>
        <button v-if="round" class="btn ghost" data-testid="ho-reset" type="button" @click="resetActive">
          放弃本轮，重新选择范围
        </button>
      </div>
      <p class="ho-hint">统计口径沿用工作台：待处理取记录的待处理标记，异常量取异常标记；同一条记录可同时计入两项。清单列与工作台 CSV 完全一致。</p>
      <p v-if="actionError" class="error-text" data-testid="ho-error">{{ actionError }}</p>
    </div>

    <template v-if="round && baseline">
      <!-- 已核对版本（基线） -->
      <article class="card-panel ho-version-panel" data-testid="ho-baseline-panel">
        <div class="ho-panel-head">
          <div>
            <h3>2. 交班人已核对的版本</h3>
            <p class="ho-meta">
              轮次号 <code data-testid="ho-round-id">{{ round.id }}</code>
              ｜ <span data-testid="ho-baseline-version">{{ baseline.label }}</span>
              ｜ 核对时间 {{ formatTime(baseline.capturedAt) }}
            </p>
          </div>
          <button class="btn" type="button" data-testid="ho-baseline-download" @click="downloadCheckVersion(baseline.id)">
            下载该核对版清单（核对稿）
          </button>
        </div>

        <div class="stat-row">
          <article class="stat-card">
            <span class="stat-label">范围记录总数</span>
            <strong class="stat-value" data-testid="ho-baseline-created">{{ baseline.scope.created }}</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">待处理</span>
            <strong class="stat-value" data-testid="ho-baseline-pending">{{ baseline.scope.pending }}</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">异常量</span>
            <strong class="stat-value" data-testid="ho-baseline-abnormal">{{ baseline.scope.abnormal }}</strong>
          </article>
        </div>

        <table class="data-table ho-overview-table" data-testid="ho-version-overview">
          <thead>
            <tr><th>业务模块</th><th>记录总数</th><th>待处理</th><th>异常量</th></tr>
          </thead>
          <tbody>
            <tr
              v-for="row in baseline.overview.modules"
              :key="row.key"
              :data-testid="`ho-version-module-${row.key}`"
            >
              <td>{{ row.name }}</td>
              <td>{{ row.created }}</td>
              <td>{{ row.pending }}</td>
              <td>{{ row.abnormal }}</td>
            </tr>
          </tbody>
        </table>

        <div v-for="file in baseline.files" :key="file.moduleKey" class="ho-manifest" :data-testid="`ho-manifest-${file.moduleKey}`">
          <h4>清单：{{ file.moduleName }}（{{ file.rowCount }} 条）</h4>
          <p class="ho-columns" data-testid="ho-manifest-columns">清单列：{{ file.columns.join('、') }}</p>
          <div class="table-scroll">
            <table class="data-table ho-preview-table" data-testid="ho-manifest-preview">
              <thead>
                <tr><th v-for="column in file.columns" :key="column">{{ column }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="previewRow in previewRows(file)" :key="String(previewRow.id)" :data-testid="`ho-preview-row-${file.moduleKey}-${previewRow.id}`">
                  <td v-for="column in file.columns" :key="column">{{ formatCell(previewRow[column]) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="file.rowCount > PREVIEW_LIMIT" class="ho-hint">仅预览前 {{ PREVIEW_LIMIT }} 条；签发后下载的 CSV 包含全部 {{ file.rowCount }} 条，且与上面的数字同版。</p>
        </div>
      </article>

      <!-- 本轮所有核对版本：旧版数字与撤回后新版数字都可随时查询 -->
      <article class="card-panel" data-testid="ho-versions">
        <h3>本轮核对过的版本（快照只读，数字与清单同版）</h3>
        <table class="data-table" data-testid="ho-versions-table">
          <thead>
            <tr><th>版本</th><th>核对时间</th><th>记录总数</th><th>待处理</th><th>异常量</th><th>指纹</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr
              v-for="version in round.versions"
              :key="version.id"
              :data-testid="`ho-version-${version.seq}`"
              :data-version-id="version.id"
            >
              <td>
                {{ version.label }}
                <span v-if="version.id === round.baselineVersionId" class="ho-status status-issued">当前核对版</span>
                <span v-if="version.id === round.issuedVersionId" class="ho-status status-received">正式签发</span>
              </td>
              <td>{{ formatTime(version.capturedAt) }}</td>
              <td :data-testid="`ho-version-${version.seq}-created`">{{ version.scope.created }}</td>
              <td :data-testid="`ho-version-${version.seq}-pending`">{{ version.scope.pending }}</td>
              <td :data-testid="`ho-version-${version.seq}-abnormal`">{{ version.scope.abnormal }}</td>
              <td><code>{{ version.fingerprint }}</code></td>
              <td class="row-actions">
                <button class="link" type="button" :data-testid="`ho-version-view-${version.seq}`" @click="toggleVersionView(version.id)">
                  {{ viewingVersionId === version.id ? '收起清单预览' : '查看该版清单' }}
                </button>
                <button class="link" type="button" :data-testid="`ho-version-download-${version.seq}`" @click="downloadCheckVersion(version.id)">
                  下载该版 CSV
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="viewingVersion" class="ho-version-view" :data-testid="`ho-version-view-panel-${viewingVersion.seq}`">
          <h4>{{ viewingVersion.label }} 的清单预览（与该版统计同一份快照）</h4>
          <div v-for="file in viewingVersion.files" :key="file.moduleKey" class="ho-manifest">
            <p class="ho-columns">{{ file.moduleName }}：{{ file.columns.join('、') }}（共 {{ file.rowCount }} 条）</p>
            <div class="table-scroll">
              <table class="data-table ho-preview-table">
                <thead>
                  <tr><th v-for="column in file.columns" :key="column">{{ column }}</th></tr>
                </thead>
                <tbody>
                  <tr
                    v-for="previewRow in versionPreviewRows(viewingVersion, file.moduleKey)"
                    :key="String(previewRow.id)"
                    :data-testid="`ho-version-view-row-${viewingVersion.seq}-${file.moduleKey}-${previewRow.id}`"
                  >
                    <td v-for="column in file.columns" :key="column">{{ formatCell(previewRow[column]) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="file.rowCount > PREVIEW_LIMIT" class="ho-hint">仅预览前 {{ PREVIEW_LIMIT }} 条；下载该版 CSV 可取得全部 {{ file.rowCount }} 条。</p>
          </div>
        </div>
      </article>

      <!-- 最新数据与差异监测 -->
      <article class="card-panel" data-testid="ho-live-panel">
        <div class="ho-panel-head">
          <div>
            <h3>3. 最新数据（其他标签页的流转会实时反映到这里）</h3>
            <p class="ho-meta">刷新时间 {{ liveCheckedAt ? formatTime(liveCheckedAt) : '—' }}</p>
          </div>
          <button class="btn" type="button" data-testid="ho-refresh-live" @click="refreshLive">刷新最新数字</button>
        </div>
        <div v-if="live" class="stat-row">
          <article class="stat-card">
            <span class="stat-label">当前记录总数</span>
            <strong class="stat-value" data-testid="ho-live-created">{{ live.current.scope.created }}</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">当前待处理</span>
            <strong class="stat-value" data-testid="ho-live-pending">{{ live.current.scope.pending }}</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">当前异常量</span>
            <strong class="stat-value" data-testid="ho-live-abnormal">{{ live.current.scope.abnormal }}</strong>
          </article>
        </div>
        <div v-if="live && live.diff.drift" class="ho-drift-banner" data-testid="ho-drift-banner">
          检测到核对版本之后数据发生变化：基线指纹 {{ baseline.fingerprint }}，最新指纹 {{ live.current.fingerprint }}。提交交班时可选择按旧版签发或暂停核对新版。
        </div>
        <div v-else-if="live" class="ho-same-banner" data-testid="ho-live-same">最新数字与已核对版本一致，可以直接签发。</div>
        <p v-if="live && live.diff.drift" class="ho-hint" data-testid="ho-live-diff-hint">
          完整新旧差异在点击「提交交班」后的选择窗口中展示；选择暂停后会常驻在下方暂停面板。
        </p>
      </article>

      <!-- 暂停态：差异常驻，等待重新核对 -->
      <article v-if="round.status === 'paused'" class="card-panel ho-paused-panel" data-testid="ho-paused-panel">
        <h3>交班已暂停：请核对新旧差异后重新核对新一版</h3>
        <DiffTable v-if="pauseDiff" :diff="pauseDiff" />
        <div class="page-actions">
          <button class="btn primary" data-testid="ho-recheck" type="button" :disabled="busy" @click="recheck">
            重新核对最新数字（生成新版 V{{ round.versions.length + 1 }}）
          </button>
        </div>
      </article>

      <!-- 提交/签发动作 -->
      <article v-if="round.status === 'reviewing'" class="card-panel ho-submit-panel">
        <h3>4. 提交交班</h3>
        <p class="ho-hint">
          提交只处理这一轮、不重新选择范围。若核对后数字有变化，会先弹出新旧差异，由你决定按原核对版签发还是暂停重核。
          一轮只有一份正式签发结果，签发后清单内容即被冻结。
        </p>
        <div class="page-actions">
          <button class="btn primary" data-testid="ho-submit" type="button" :disabled="busy" @click="submit">
            {{ submitLabel }}
          </button>
        </div>
      </article>

      <!-- 正式签发结果 -->
      <article v-if="round.status === 'issued' || round.status === 'received'" class="card-panel ho-issued-panel" data-testid="ho-issued-panel">
        <h3>
          <span class="ho-badge issued" data-testid="ho-issued-badge">已正式签发</span>
          本班只有这一份正式结果
        </h3>
        <p class="ho-meta">
          轮次号 <code>{{ round.id }}</code>
          ｜ 正式版本 <span data-testid="ho-issued-version">{{ issuedVersion?.label }}</span>
          ｜ 签发时间 {{ round.issuedAt ? formatTime(round.issuedAt) : '—' }}
          <template v-if="round.status === 'received'">
            ｜ 接班人 {{ round.receiver }} 已于 {{ round.receivedAt ? formatTime(round.receivedAt) : '—' }} 接收
          </template>
        </p>
        <div class="stat-row" v-if="issuedVersion">
          <article class="stat-card">
            <span class="stat-label">签发版记录总数</span>
            <strong class="stat-value" data-testid="ho-issued-created">{{ issuedVersion.scope.created }}</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">签发版待处理</span>
            <strong class="stat-value" data-testid="ho-issued-pending">{{ issuedVersion.scope.pending }}</strong>
          </article>
          <article class="stat-card">
            <span class="stat-label">签发版异常量</span>
            <strong class="stat-value" data-testid="ho-issued-abnormal">{{ issuedVersion.scope.abnormal }}</strong>
          </article>
        </div>
        <div class="page-actions">
          <button
            v-for="file in issuedVersion?.files ?? []"
            :key="file.moduleKey"
            class="btn primary"
            type="button"
            :data-testid="`ho-issued-download-${file.moduleKey}`"
            @click="downloadIssuedFile(file.moduleKey)"
          >
            下载正式清单：{{ round.id }}-{{ file.moduleKey }}.csv（{{ file.rowCount }} 条）
          </button>
          <RouterLink class="btn" data-testid="ho-goto-receive" to="/receive">前往接班入口接收</RouterLink>
        </div>
      </article>
    </template>

    <!-- 差异选择弹窗 -->
    <div v-if="showDriftDialog && live" class="modal-backdrop" data-testid="ho-drift-dialog" role="dialog" aria-modal="true" aria-label="交班版本差异">
      <div class="modal ho-drift-modal">
        <h3>核对后数字出现变化，请选择签发版本</h3>
        <p class="ho-hint">
          交班范围仍为「{{ round?.scopeName }}」，不会重新选择。下面是你核对的旧版与当前最新结果的差异；
          两种走法都会保证同一轮的统计与可下载清单同版，且不会把工作台里已撤回的记录写回草稿。
        </p>
        <DiffTable :diff="live.diff" />
        <div class="page-actions ho-drift-actions">
          <button class="btn ghost" data-testid="ho-drift-cancel" type="button" @click="showDriftDialog = false">返回查看</button>
          <button class="btn" data-testid="ho-pause" type="button" :disabled="busy" @click="choosePause">
            暂停这次交班，显示新旧差异
          </button>
          <button class="btn primary" data-testid="ho-issue-baseline" type="button" :disabled="busy" @click="chooseIssueBaseline">
            按交班人原先核对的一版签发
          </button>
        </div>
      </div>
    </div>

    <!-- 历史轮次 -->
    <section class="card-panel" data-testid="ho-rounds">
      <h3>交班轮次记录</h3>
      <p v-if="!rounds.length" class="empty-state">还没有交班轮次，先在上方核对并建立一轮。</p>
      <table v-else class="data-table">
        <thead>
          <tr><th>轮次号</th><th>交班范围</th><th>状态</th><th>建立时间</th><th>正式版本</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="item in rounds" :key="item.id" :data-testid="`ho-round-${item.id}`" :data-status="item.status">
            <td><code>{{ item.id }}</code></td>
            <td>{{ item.scopeName }}</td>
            <td><span class="ho-status" :class="`status-${item.status}`">{{ statusLabel(item.status) }}</span></td>
            <td>{{ formatTime(item.createdAt) }}</td>
            <td>{{ item.issuedVersionId ? issuedVersionOf(item)?.label ?? '—' : '—' }}</td>
            <td class="row-actions">
              <button class="link" type="button" :data-testid="`ho-open-${item.id}`" @click="openRound(item.id)">打开</button>
              <RouterLink v-if="item.status === 'issued' || item.status === 'received'" class="link" :to="'/receive'">接班入口</RouterLink>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'

import { MODULES, MODULE_BY_KEY } from '@/data/modules'
import type { EntryRow } from '@/data/types'
import {
  SCOPE_ALL,
  baselineVersion,
  createRound,
  diffAgainstBaseline,
  downloadRoundFile,
  downloadVersionFile,
  getRound,
  issueRound,
  listRounds,
  pauseRound,
  recheckRound,
  type HandoverRound,
  type HandoverVersion,
  type VersionDiff,
} from '@/api/handover'
import { storageKey as entriesStorageKey } from '@/data/local-store'
import DiffTable from '@/components/DiffTable.vue'

const PREVIEW_LIMIT = 5

const route = useRoute()
const initialScope = typeof route.query.scope === 'string' &&
  (route.query.scope === SCOPE_ALL || MODULE_BY_KEY.has(route.query.scope))
  ? route.query.scope
  : 'filtr'

const scopeKey = ref<string>(initialScope)
const round = ref<HandoverRound | null>(null)
const rounds = ref<HandoverRound[]>([])
const busy = ref(false)
const actionError = ref('')
const showDriftDialog = ref(false)
const live = ref<{ current: ReturnType<typeof diffAgainstBaseline>['current']; diff: VersionDiff } | null>(null)
const liveCheckedAt = ref<number | null>(null)
const viewingVersionId = ref<string | null>(null)

const baseline = computed(() => (round.value ? baselineVersion(round.value) : null))
const viewingVersion = computed<HandoverVersion | null>(() => {
  if (!round.value || !viewingVersionId.value) return null
  return round.value.versions.find((version) => version.id === viewingVersionId.value) ?? null
})
const issuedVersion = computed(() => {
  const current = round.value
  if (!current || !current.issuedVersionId) return null
  return current.versions.find((version) => version.id === current.issuedVersionId) ?? null
})
const pauseDiff = computed<VersionDiff | null>(() => (live.value?.diff.drift ? live.value.diff : null))
const submitLabel = computed(() => {
  if (round.value?.status === 'paused') return '按重新核对的新版签发'
  if (baseline.value && live.value?.diff.drift) return '提交交班（检测差异后选择版本）'
  return '提交交班并签发'
})

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', { hour12: false })
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  return String(value)
}

function previewRows(file: { moduleKey: string }): EntryRow[] {
  const version = baseline.value
  if (!version) return []
  return (version.rows[file.moduleKey] ?? []).slice(0, PREVIEW_LIMIT)
}

function versionPreviewRows(version: HandoverVersion, moduleKey: string): EntryRow[] {
  return (version.rows[moduleKey] ?? []).slice(0, PREVIEW_LIMIT)
}

function toggleVersionView(versionId: string) {
  viewingVersionId.value = viewingVersionId.value === versionId ? null : versionId
}

function statusLabel(status: HandoverRound['status']): string {
  switch (status) {
    case 'reviewing': return '核对中（未签发）'
    case 'paused': return '已暂停（待重核）'
    case 'issued': return '已签发（待接收）'
    case 'received': return '接班人已接收'
  }
}

function issuedVersionOf(item: HandoverRound) {
  return item.versions.find((version) => version.id === item.issuedVersionId) ?? null
}

function loadRounds() {
  rounds.value = listRounds().sort((a, b) => b.createdAt - a.createdAt)
}

function refreshLive() {
  if (!round.value) return
  try {
    const result = diffAgainstBaseline(round.value)
    live.value = result
    liveCheckedAt.value = Date.now()
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '最新数字读取失败'
  }
}

function applyRound(next: HandoverRound | null) {
  if (!next) {
    actionError.value = '交班轮次不存在或已被清除'
    return
  }
  round.value = next
  scopeKey.value = next.scopeKey
  loadRounds()
  refreshLive()
}

function startCheck() {
  actionError.value = ''
  busy.value = true
  try {
    const created = createRound(scopeKey.value)
    applyRound(created)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '建立交班轮次失败'
  } finally {
    busy.value = false
  }
}

function openRound(id: string) {
  actionError.value = ''
  const target = getRound(id)
  if (!target) {
    actionError.value = '找不到该交班轮次'
    return
  }
  applyRound(target)
}

function resetActive() {
  round.value = null
  live.value = null
  viewingVersionId.value = null
  showDriftDialog.value = false
  scopeKey.value = initialScope
}

async function submit() {
  if (!round.value || busy.value) return
  actionError.value = ''
  busy.value = true
  try {
    const result = diffAgainstBaseline(round.value)
    live.value = result
    liveCheckedAt.value = Date.now()
    if (result.diff.drift) {
      showDriftDialog.value = true
      return
    }
    const issued = issueRound(round.value.id, round.value.baselineVersionId)
    applyRound(issued)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '提交交班失败'
  } finally {
    busy.value = false
  }
}

function chooseIssueBaseline() {
  if (!round.value) return
  busy.value = true
  try {
    // 第一支：按交班人原先核对的旧版正式签发；快照内容原样冻结。
    const issued = issueRound(round.value.id, round.value.baselineVersionId)
    showDriftDialog.value = false
    applyRound(issued)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '签发失败'
  } finally {
    busy.value = false
  }
}

function choosePause() {
  if (!round.value) return
  busy.value = true
  try {
    const paused = pauseRound(round.value.id)
    showDriftDialog.value = false
    applyRound(paused)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '暂停失败'
  } finally {
    busy.value = false
  }
}

function recheck() {
  if (!round.value) return
  busy.value = true
  try {
    const next = recheckRound(round.value.id)
    applyRound(next)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '重新核对失败'
  } finally {
    busy.value = false
  }
}

function downloadCheckVersion(versionId: string) {
  if (!round.value) return
  try {
    downloadVersionFile(round.value.id, versionId)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '核对版清单下载失败'
  }
}

function downloadIssuedFile(moduleKey: string) {
  if (!round.value) return
  try {
    downloadRoundFile(round.value.id, moduleKey)
  } catch (error) {
    actionError.value = error instanceof Error ? error.message : '正式清单下载失败'
  }
}

function onStorageChange(event: StorageEvent) {
  if (event.key === entriesStorageKey() || event.key === 'script-guard-desk:handovers:v1') {
    loadRounds()
    refreshLive()
  }
}

onMounted(() => {
  loadRounds()
  if (typeof route.query.round === 'string') {
    const target = getRound(route.query.round)
    if (target) applyRound(target)
  }
  window.addEventListener('storage', onStorageChange)
})

onUnmounted(() => {
  window.removeEventListener('storage', onStorageChange)
})
</script>
