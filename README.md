# 脚本拦截看板

登记跨域脚本拦截规则，核对启用前后的请求过滤及安全风险处置。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台（路由按需加载）
│   ├── src/views/Overview.vue            运营概览：重新统计 + 交班入口（首屏轻量）
│   ├── src/views/HandoverView.vue        交班台：核对版本、新旧差异、按版签发/暂停重核
│   ├── src/views/ReceiveView.vue         接班入口：接收轮次、下载同版正式清单
│   ├── src/components/DiffTable.vue      交班新旧数字/记录差异表
│   ├── src/domain/           每个模块独立数据计算与状态逻辑（仅工作台 chunk）
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、工作台导出
│   ├── src/api/overview.ts        概览统计（轻量读数，不引入领域规则）
│   ├── src/api/handover.ts         交班轮次：版本快照、差异比对、签发/接收状态机
│   ├── src/data/             模块元数据 / 轻量目录 / 示例数据 / CSV / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 拦截规则 | `filtr` | 拦截规则 | 规则名称、匹配模式、生效范围 |
| 跨域白名单 | `domain` | 跨域白名单 | 域名、通配范围、协议限制 |
| 脚本标签 | `script` | 脚本标签 | 标签来源、脚本摘要、哈希校验 |
| CSP策略 | `csp` | CSP策略 | 策略名称、允许来源、报告端点 |
| 违规事件 | `violation` | 违规事件 | 受侵资源、违规类型、发生时刻 |
| 注入检测 | `inject` | 注入检测 | 检测规则、目标元素、检测时刻 |
| 沙箱隔离 | `sandbox` | 沙箱隔离 | 隔离标识、宿主页面、隔离等级 |
| 内嵌框架 | `iframe` | 内嵌框架 | 框架来源、权限声明、嵌套深度 |
| Cookie策略 | `cookie` | Cookie策略 | 站点范围、跨站行为、安全标记 |
| 重定向链 | `redirect` | 重定向链 | 起始URL、跳转次数、最终目标 |
| 表单提交 | `form` | 表单提交 | 表单编号、提交目标、字段加密 |
| 存储审计 | `storage` | 存储审计 | 存储类型、键名列表、数据体积 |
| Worker审查 | `worker` | Worker审查 | Worker脚本、消息端口、终止条件 |
| eval追踪 | `eval` | eval追踪 | 调用来源、参数预览、异常处理 |
| 导航策略 | `nav` | 导航策略 | 目标URL、打开方式、来源验证 |
| 协议检查 | `protoc` | 协议检查 | 请求URL、协议版本、证书链 |
| 资源哈希 | `hash` | 资源哈希 | 资源路径、算法名称、哈希数值 |
| 污点汇集 | `sink` | 污点汇集 | 汇点路径、来源分支、流经标记 |

## 交班与接班

运营概览的「核对并签发交班清单」（或概览表每个模块行的「核对该模块并交班」）进入
`/handover` 交班台：

1. 选择交班范围（默认「拦截规则」，也可选任一模块或全部模块），点击「核对当前数字，建立交班轮次」，
   系统把当时的待处理/异常量统计与同版 CSV 清单冻结为一个只读版本（V1）。
2. 其他标签页撤回记录后，交班台的最新数字与差异表通过 `storage` 事件实时刷新；提交时若发现
   核对后版本已变化，会弹出新旧差异（汇总指标与记录级字段），有两条走法：
   - **按原核对版签发**：正式结果就是交班人已核对的 V1，清单中第一条仍是撤回前的状态（如「草稿」）；
   - **暂停交班**：轮次进入「已暂停」，接班入口暂不能接收；交班人「重新核对最新数字」生成 V2 后再签发，
     正式清单即包含「已撤回」等最新状态。
3. `/receive` 接班入口列出全部轮次：已签发轮次可「接收本班」并下载该轮冻结的正式 CSV
   （列与工作台 CSV 一致：`id`、模块登记字段、`status`）；核对中/已暂停轮次没有接收与下载入口。

不变量：同一轮的统计与可下载清单来自同一份行快照；一轮只有一份正式签发结果（重复提交/重复接收幂等）；
交班快照只读取并深拷贝工作台数据，任何签发/接收/下载都不会把工作台里已撤回的记录写回草稿。
轮次持久化在 `script-guard-desk:handovers:v1`，与工作台数据键 `script-guard-desk:entries` 分开。

跨标签页一致性：`local-store` 监听 `storage` 事件作废内存缓存，概览「重新统计」与交班核对都会
强制重读 localStorage，因此一个标签页的撤回会立即反映到另一个标签页的统计。

## 首屏体积

路由全部按需加载：直接打开 `/` 只加载 Vue、vue-router、概览与轻量数据层；工作台（含 18 个模块的
领域逻辑）、交班台、接班页都是独立 chunk，点击进入时才下载。生产构建经 gzip 传输后，
Chromium 冷缓存打开运营概览、首次看到模块汇总时，已传脚本合计约 43 KB（上限 45000 B）。

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `script-guard-desk:entries` 这一项，或调用 `resetModule(模块)`。
