<template>
  <div class="ho-diff" data-testid="ho-diff">
    <div v-if="diff.statsChanges.length" class="ho-diff-block">
      <h4>汇总数字差异（待处理、异常量口径不变）</h4>
      <table class="data-table ho-diff-table" data-testid="ho-diff-stats">
        <thead>
          <tr><th>模块</th><th>指标</th><th>核对版本</th><th>当前最新</th><th>变化</th></tr>
        </thead>
        <tbody>
          <tr
            v-for="(change, index) in diff.statsChanges"
            :key="`stat-${change.moduleKey}-${change.field}-${index}`"
            :data-testid="`ho-diff-stat-${change.moduleKey}-${change.field}`"
          >
            <td>{{ change.moduleName }}</td>
            <td>{{ change.fieldLabel }}</td>
            <td class="ho-old">{{ change.oldValue }}</td>
            <td class="ho-new">{{ change.nextValue }}</td>
            <td :class="change.nextValue - change.oldValue > 0 ? 'ho-up' : 'ho-down'">
              {{ change.nextValue - change.oldValue > 0 ? '+' : '' }}{{ change.nextValue - change.oldValue }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="diff.rowChanges.length" class="ho-diff-block">
      <h4>记录级差异（快照仅作比对，不会回写工作台）</h4>
      <div class="table-scroll">
        <table class="data-table ho-diff-table" data-testid="ho-diff-rows">
          <thead>
            <tr><th>模块</th><th>编号</th><th>字段</th><th>核对版本</th><th>当前最新</th></tr>
          </thead>
          <tbody>
            <tr
              v-for="(change, index) in diff.rowChanges"
              :key="`row-${change.moduleKey}-${change.id}-${change.field}-${index}`"
              :data-testid="`ho-diff-row-${change.moduleKey}-${change.id}-${change.field}`"
            >
              <td>{{ change.moduleName }}</td>
              <td>第 {{ change.id }} 条</td>
              <td>{{ change.fieldLabel }}</td>
              <td class="ho-old">{{ change.oldValue }}</td>
              <td class="ho-new">{{ change.nextValue }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <p v-if="!diff.statsChanges.length && !diff.rowChanges.length" class="ho-same-banner">
      两个版本的数字与清单行完全一致。
    </p>
  </div>
</template>

<script setup lang="ts">
import type { VersionDiff } from '@/api/handover'

defineProps<{ diff: VersionDiff }>()
</script>
