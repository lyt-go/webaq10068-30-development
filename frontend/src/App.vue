<template>
  <div class="app-shell">
    <aside class="app-side">
      <h1 class="app-title">脚本拦截看板</h1>
      <nav class="nav-list">
        <RouterLink v-for="item in navItems" :key="item.path" :to="item.path" class="nav-item" :data-testid="item.testid">
          {{ item.label }}
        </RouterLink>
      </nav>
    </aside>
    <main class="app-main">
      <header class="app-head">
        <span class="head-desc">登记跨域脚本拦截规则，核对启用前后的请求过滤及安全风险处置。</span>
      </header>
      <RouterView :key="$route.path" />
    </main>
  </div>
</template>

<script setup lang="ts">
const navItems = [
  { label: '运营概览', path: '/', testid: 'nav-overview' },
  { label: '交班签发', path: '/handover', testid: 'nav-handover' },
  { label: '接班入口', path: '/receive', testid: 'nav-receive' },
  { label: '拦截规则', path: '/filtr', testid: 'nav-filtr' },
  { label: '跨域白名单', path: '/domain', testid: 'nav-domain' },
  { label: '脚本标签', path: '/script', testid: 'nav-script' },
  { label: 'CSP策略', path: '/csp', testid: 'nav-csp' },
  { label: '违规事件', path: '/violation', testid: 'nav-violation' },
  { label: '注入检测', path: '/inject', testid: 'nav-inject' },
  { label: '沙箱隔离', path: '/sandbox', testid: 'nav-sandbox' },
  { label: '内嵌框架', path: '/iframe', testid: 'nav-iframe' },
  { label: 'Cookie策略', path: '/cookie', testid: 'nav-cookie' },
  { label: '重定向链', path: '/redirect', testid: 'nav-redirect' },
  { label: '表单提交', path: '/form', testid: 'nav-form' },
  { label: '存储审计', path: '/storage', testid: 'nav-storage' },
  { label: 'Worker审查', path: '/worker', testid: 'nav-worker' },
  { label: 'eval追踪', path: '/eval', testid: 'nav-eval' },
  { label: '导航策略', path: '/nav', testid: 'nav-nav' },
  { label: '协议检查', path: '/protoc', testid: 'nav-protoc' },
  { label: '资源哈希', path: '/hash', testid: 'nav-hash' },
  { label: '污点汇集', path: '/sink', testid: 'nav-sink' },
]
</script>
