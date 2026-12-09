<template>
  <section class="page" data-testid="receive-page">
    <header class="page-head">
      <div>
        <h2>接班入口</h2>
        <p class="page-desc">
          接班人在这里查看已签发的交班轮次，一键接收，并下载与签发数字同版的 CSV 清单。
          核对中或已暂停的轮次尚未形成正式结果，不能接收、也没有正式文件可下载。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" data-testid="receive-back-overview" to="/">返回运营概览</RouterLink>
        <RouterLink class="btn" data-testid="receive-goto-handover" to="/handover">去交班台</RouterLink>
        <button class="btn" data-testid="receive-refresh" type="button" @click="reload">刷新列表</button>
      </div>
    </header>

    <label class="receive-name">
      <span>接班人姓名（接收时记录，可选）</span>
      <input v-model="receiverName" class="ho-select" data-testid="receive-receiver-name" placeholder="例如：值班接班同事" />
    </label>

    <div v-if="errorMessage" class="error-text" data-testid="receive-error">{{ errorMessage }}</div>

    <section class="receive-list" data-testid="receive-list">
      <article
        v-for="round in rounds"
        :key="round.id"
        class="card-panel receive-round"
        :data-testid="`receive-round-${round.id}`"
        :data-status="round.status"
      >
        <div class="receive-round-head">
          <div>
            <h3>
              <code data-testid="receive-round-id">{{ round.id }}</code>
              <span class="ho-status" :class="`status-${round.status}`" data-testid="receive-status">
                {{ statusLabel(round.status) }}
              </span>
            </h3>
            <p class="ho-meta">
              交班范围：{{ round.scopeName }}
              ｜ 建立于 {{ formatTime(round.createdAt) }}
              <template v-if="round.issuedAt">｜ 签发于 {{ formatTime(round.issuedAt) }}</template>
            </p>
          </div>
          <div class="receive-actions">
            <button
              v-if="round.status === 'issued'"
              class="btn primary"
              type="button"
              :data-testid="`receive-accept-${round.id}`"
              :disabled="busyId === round.id"
              @click="accept(round)"
            >
              {{ busyId === round.id ? '接收中…' : '接收本班' }}
            </button>
            <span v-else-if="round.status === 'received'" class="receive-received" :data-testid="`receive-received-${round.id}`">
              已于 {{ round.receivedAt ? formatTime(round.receivedAt) : '—' }} 由 {{ round.receiver ?? '接班人' }} 接收
            </span>
            <RouterLink
              v-if="round.status === 'reviewing' || round.status === 'paused'"
              class="btn ghost"
              :data-testid="`receive-continue-${round.id}`"
              :to="`/handover?round=${encodeURIComponent(round.id)}`"
            >
              未完成签发，回交班台继续
            </RouterLink>
          </div>
        </div>

        <template v-if="issuedVersionOf(round)">
          <div class="stat-row">
            <article class="stat-card">
              <span class="stat-label">签发版记录总数</span>
              <strong class="stat-value" :data-testid="`receive-created-${round.id}`">{{ issuedVersionOf(round)?.scope.created }}</strong>
            </article>
            <article class="stat-card">
              <span class="stat-label">签发版待处理</span>
              <strong class="stat-value" :data-testid="`receive-pending-${round.id}`">{{ issuedVersionOf(round)?.scope.pending }}</strong>
            </article>
            <article class="stat-card">
              <span class="stat-label">签发版异常量</span>
              <strong class="stat-value" :data-testid="`receive-abnormal-${round.id}`">{{ issuedVersionOf(round)?.scope.abnormal }}</strong>
            </article>
          </div>

          <div class="receive-files" data-testid="receive-files">
            <p class="ho-hint">以下文件就是签发时冻结的同版清单（列与工作台 CSV 一致），随时可重新下载这一班的实际文件：</p>
            <div v-for="file in issuedVersionOf(round)?.files ?? []" :key="file.moduleKey" class="receive-file-row">
              <span class="receive-file-name">{{ round.id }}-{{ file.moduleKey }}.csv（{{ file.moduleName }}，{{ file.rowCount }} 条，{{ file.columns.length }} 列）</span>
              <button
                class="btn"
                type="button"
                :data-testid="`receive-download-${round.id}-${file.moduleKey}`"
                @click="download(round.id, file.moduleKey)"
              >
                下载清单 CSV
              </button>
              <button
                v-if="issuedVersionOf(round)?.files.length === 1"
                class="btn primary"
                type="button"
                :data-testid="`receive-download-${round.id}`"
                @click="download(round.id, file.moduleKey)"
              >
                下载这一班的实际文件
              </button>
            </div>
          </div>
        </template>

        <div v-else class="receive-not-ready" :data-testid="`receive-not-ready-${round.id}`">
          本轮尚在{{ round.status === 'paused' ? '差异核对暂停' : '核对' }}阶段，没有正式签发结果，暂不能接收或下载。
        </div>
      </article>

      <div v-if="!rounds.length" class="empty-state receive-empty" data-testid="receive-empty">
        还没有交班轮次。请先到运营概览点击「核对并签发交班清单」完成一次签发。
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

import {
  downloadRoundFile,
  handoverStorageKey,
  listRounds,
  receiveRound,
  type HandoverRound,
} from '@/api/handover'

const rounds = ref<HandoverRound[]>([])
const receiverName = ref('')
const busyId = ref<string | null>(null)
const errorMessage = ref('')

function statusLabel(status: HandoverRound['status']): string {
  switch (status) {
    case 'reviewing': return '核对中 · 未签发'
    case 'paused': return '已暂停 · 待重新核对'
    case 'issued': return '已签发 · 待接收'
    case 'received': return '已接收'
  }
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('zh-CN', { hour12: false })
}

function issuedVersionOf(round: HandoverRound) {
  return round.versions.find((version) => version.id === round.issuedVersionId) ?? null
}

function reload() {
  rounds.value = listRounds().sort((a, b) => b.createdAt - a.createdAt)
}

function accept(round: HandoverRound) {
  errorMessage.value = ''
  busyId.value = round.id
  try {
    const updated = receiveRound(round.id, receiverName.value)
    if (!updated) throw new Error('该轮次当前状态不能接收')
    reload()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '接收失败'
  } finally {
    busyId.value = null
  }
}

function download(roundId: string, moduleKey: string) {
  errorMessage.value = ''
  try {
    downloadRoundFile(roundId, moduleKey)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '清单下载失败'
  }
}

function onStorageChange(event: StorageEvent) {
  if (event.key === handoverStorageKey()) reload()
}

onMounted(() => {
  reload()
  window.addEventListener('storage', onStorageChange)
})

onUnmounted(() => {
  window.removeEventListener('storage', onStorageChange)
})
</script>
