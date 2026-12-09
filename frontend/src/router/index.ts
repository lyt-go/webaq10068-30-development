import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'

// 工作台（含全部模块的领域规则）与交班/接班页面按需加载，
// 直接打开运营概览时不会下载整个工作台的脚本。
const WorkbenchView = () => import('@/views/WorkbenchView.vue')
const HandoverView = () => import('@/views/HandoverView.vue')
const ReceiveView = () => import('@/views/ReceiveView.vue')

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/handover', name: 'handover', component: HandoverView },
    { path: '/receive', name: 'receive', component: ReceiveView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
