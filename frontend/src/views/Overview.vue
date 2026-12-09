<template>
  <section class="page" data-testid="overview-page">
    <header class="page-head">
      <div>
        <h2>运营概览</h2>
        <p class="page-desc">汇总各业务模块的关键指标，先看总量再看异常。</p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" data-testid="overview-receive-entry" to="/receive">接班入口</RouterLink>
        <button class="btn primary" data-testid="handover-entry" type="button" @click="openHandover()">
          核对并签发交班清单
        </button>
        <button class="btn" data-testid="overview-refresh" type="button" @click="refresh">重新统计</button>
      </div>
    </header>
    <div class="stat-row">
      <article v-for="card in cards" :key="card.label" class="stat-card" :data-testid="`overview-card-${card.label}`">
        <span class="stat-label">{{ card.label }}</span>
        <strong class="stat-value">{{ card.value }}</strong>
      </article>
    </div>
    <table class="data-table" data-testid="overview-table">
      <thead>
        <tr><th>业务模块</th><th>记录总数</th><th>待处理</th><th>异常量</th><th>交班</th></tr>
      </thead>
      <tbody>
        <tr
          v-for="row in moduleRows"
          :key="row.key"
          :data-testid="`overview-module-${row.key}`"
          :data-module="row.key"
          :data-created="row.created"
          :data-pending="row.pending"
          :data-abnormal="row.abnormal"
        >
          <td>{{ row.name }}</td>
          <td data-field="created">{{ row.created }}</td>
          <td data-field="pending">{{ row.pending }}</td>
          <td data-field="abnormal">{{ row.abnormal }}</td>
          <td>
            <button
              class="link"
              type="button"
              :data-testid="`overview-handover-${row.key}`"
              @click="openHandover(row.key)"
            >
              核对该模块并交班
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <footer class="page-foot">
      <span>数据保存在本机浏览器里，换浏览器或清缓存会回到示例数据；其他标签页的流转会在重新统计时同步</span>
      <RouterLink class="link" to="/handover">交班签发入口</RouterLink>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { loadOverviewFresh } from '@/api/overview'
import { storageKey } from '@/data/local-store'
import type { OverviewResult } from '@/data/types'

const router = useRouter()
const cards = ref<OverviewResult['cards']>([])
const moduleRows = ref<OverviewResult['modules']>([])

function refresh() {
  // 强制重读 localStorage：另一个标签页撤回/流转后，这里立刻拿到最新口径。
  const payload = loadOverviewFresh()
  cards.value = payload.cards
  moduleRows.value = payload.modules
}

function openHandover(scopeKey?: string) {
  void router.push({ path: '/handover', query: scopeKey ? { scope: scopeKey } : {} })
}

// 其他标签页写入工作台数据时自动刷新概览，不必先手动点「重新统计」。
function onStorageChange(event: StorageEvent) {
  if (event.key === storageKey()) refresh()
}

onMounted(() => {
  refresh()
  window.addEventListener('storage', onStorageChange)
})

onUnmounted(() => {
  window.removeEventListener('storage', onStorageChange)
})
</script>
