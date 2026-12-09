// 运营概览首屏只需要模块的 key 与名称；完整字段/状态/动作元数据在
// data/modules.ts（仅工作台与交班页面按需加载），避免首包带上全部模块配置。
export type ModuleCatalogEntry = { key: string; name: string }

export const MODULE_CATALOG: ModuleCatalogEntry[] = [
  { key: 'filtr', name: '拦截规则' },
  { key: 'domain', name: '跨域白名单' },
  { key: 'script', name: '脚本标签' },
  { key: 'csp', name: 'CSP策略' },
  { key: 'violation', name: '违规事件' },
  { key: 'inject', name: '注入检测' },
  { key: 'sandbox', name: '沙箱隔离' },
  { key: 'iframe', name: '内嵌框架' },
  { key: 'cookie', name: 'Cookie策略' },
  { key: 'redirect', name: '重定向链' },
  { key: 'form', name: '表单提交' },
  { key: 'storage', name: '存储审计' },
  { key: 'worker', name: 'Worker审查' },
  { key: 'eval', name: 'eval追踪' },
  { key: 'nav', name: '导航策略' },
  { key: 'protoc', name: '协议检查' },
  { key: 'hash', name: '资源哈希' },
  { key: 'sink', name: '污点汇集' },
]

export const MODULE_CATALOG_BY_KEY: Map<string, ModuleCatalogEntry> = new Map(
  MODULE_CATALOG.map((item) => [item.key, item]),
)
