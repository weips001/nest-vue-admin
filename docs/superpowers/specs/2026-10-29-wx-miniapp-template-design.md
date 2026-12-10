# 面向用户的小程序通用模板设计

日期：2026-10-29
状态：方案草案，供评审与后续实施；尚未修改业务代码。

## 1. 目标与已确认约束

在保留现有 PC 管理后台能力的基础上，提供能够独立使用的微信小程序基础模板，完成用户登录、个人资料、首页、微信支付以及后台全额退款闭环。

- 仓库继续使用一条主线维护。工程迁移与业务新增分阶段验证。
- 本次及后续本轮实施均不执行 Git 提交、推送或合并；文档、Schema、代码均保留为本地变更。
- 外层结构参考 `F:/nestjs/workspace/take-away`，根目录平铺 `server/`、`web/`、`miniapp/`。
- 三个工程独立安装依赖、维护锁文件；移除外层 pnpm workspace。
- 后端采用 Nest workspace，包含 `admin-api` 与 `wx-api`，共享 Nest libraries。
- 小程序以 F:/nestjs/workspace/take-away/miniapp 的现有模板为来源，提取并精简通用代码，沿用 uni-app、Vue 3、TypeScript、Wot UI、UnoCSS、z-paging 等依赖与工程配置；按本方案完善 Pinia 会话管理。第一版验收平台是微信小程序。
- 用户已确认支付范围为：微信支付完整闭环，以及 PC 后台发起全额退款。
- 单小程序、单直连商户是首版配置模型。多租户、服务商支付、商城、库存、优惠券、会员等级、部分退款和 H5 支付均不进入本次范围。
- “小程序人员表”包含独立数据库表，以及 PC 端人员管理页面，不复用管理员 `SysUser`。

## 2. 开箱即用的具体含义

提供两条有独立验收标准的启动路径。

### 2.1 本地演示路径

安装依赖、配置开发数据库、运行迁移与初始数据后，通过显式演示启动命令进入演示环境：

- 能浏览首页、以演示身份登录、编辑昵称和头像、退出登录。
- 能创建演示支付单，模拟成功、取消、失败、结果待确认，并在后台执行模拟全额退款。
- 演示登录和支付都必须显式启用，界面标记“演示环境，不产生真实交易”。模拟状态由后端演示适配器管理，不由前端直接修改数据库状态。
- 微信开发者工具的项目创建和导入仍需按其要求配置 AppID 或工具支持的测试身份；本地演示不需要商户支付凭据。
- 演示身份与真实微信身份使用不同身份来源；演示订单记录支付渠道。真实支付只能使用真实微信身份，避免切换配置后混用数据。
- 生产环境拒绝启用演示认证或演示支付。真实服务发生异常时，不自动切换到模拟成功。

### 2.2 真实微信路径

使用者提供自己的小程序、商户号、密钥和可访问的 HTTPS 域名后：

1. 微信 `code` 换取真实身份，首次登录自动创建用户。
2. 昵称和头像由用户主动填写或选择，不能假定 `wx.login` 会返回这些资料。
3. 服务端创建真实 JSAPI 预支付单，小程序调用 `uni.requestPayment`。
4. 付款状态经服务端验签通知或主动查单确认。
5. 管理后台发起全额退款，退款经微信回调或主动查询确认。

真实能力交付包含配置说明和验证步骤。没有微信凭据、商户权限、回调域名与真实设备验证时，只能报告自动化及模拟验证通过，不能宣称真实支付已验收。

## 3. 目标目录与依赖边界

```text
nest-vue-admin/
  package.json                         # 无业务依赖的命令入口
  scripts/dev.mjs                      # 按启动组管理子进程
  scripts/check-boundaries.mjs          # 检查后端跨层引用
  README.md
  CONTRIBUTING.md
  AGENTS.md
  docs/
  .github/workflows/

  web/
    package.json
    pnpm-lock.yaml
    src/views/wx/user/
    src/views/wx/payment/

  miniapp/
    package.json
    pnpm-lock.yaml
    manifest.config.ts
    pages.config.ts
    vite.config.ts
    env/.env.development.example
    env/.env.production.example
    src/pages/home/index.vue
    src/pages/auth/login.vue
    src/pages/my/index.vue
    src/pages/my/profile.vue
    src/pages/payment/index.vue
    src/pages/payment/orders.vue
    src/pages/payment/detail.vue
    src/services/
    src/stores/session.ts
    src/utils/
    src/static/

  server/
    package.json
    pnpm-lock.yaml
    nest-cli.json
    tsconfig.json
    jest.config.cjs
    .env.example
    server/.env.example
    apps/
      admin-api/src/                    # 原有管理后台后端
      admin-api/test/
      wx-api/src/                       # 小程序接口、认证、支付通知入口
      wx-api/test/
    libs/
      config/src/                      # 基础配置及按应用启用的校验
      database/src/                    # Prisma provider
      common/src/                      # HTTP 响应、分页、异常等通用协议
      cache/src/                       # 缓存适配、统一 key 定义
      storage/src/                     # 本地与 OSS 存储适配
      utils/src/                       # 不依赖应用的纯函数
      wechat/src/                      # 微信 code 换身份
      member/src/                      # 用户、会话、头像归属业务
      payment/src/                     # 支付单、退款单、微信支付适配
    prisma/schema.prisma
    prisma/migrations/
    prisma/seed/
```

- Nest libraries 使用 `@app/config`、`@app/database` 等统一别名；每个 library 导出自身模块与明确接口。
- 库不单独建立 `package.json`，后端共用 `server/package.json`，不额外引入后端 pnpm workspace。
- 库不得引用 `apps/`，两个应用不得直接导入对方源码。应用内 `@/` 由各自 tsconfig/Jest 配置解析。
- `libs/member` 与 `libs/payment` 不注册 Controller 或全局 Guard；应用负责入口权限与可信身份，业务服务继续验证归属和状态。
- 模板没有真实复用需求的代码留在原应用，不为目录对称搬迁所有文件。
- 根目录保留 Node 内置模块实现的脚本；当前根工具依赖按实际使用迁入各子工程，不依赖根 `node_modules` 提供隐式依赖。

### 3.1 小程序模板来源与提取清单

用户已明确要求直接采用 `F:/nestjs/workspace/take-away/miniapp` 的模板和适用库。实施采用“复制明确的通用文件 → 清理业务耦合 → 对接本项目”，不重新从脚手架搭建一套不同模板。源项目只读，修改均发生在本仓库的 `miniapp/`。

| 来源 | 处理方式 | 目标 |
| --- | --- | --- |
| package.json、pnpm-lock.yaml、tsconfig.json、eslint.config.mjs、vitest.config.ts | 保留工具链与测试配置，精简实际不用的依赖，锁定源 lockfile 的已解析版本 | 小程序独立工程配置 |
| vite.config.ts、uno.config.ts、wot-ui-resolver.ts | 复用 uni-app 插件顺序、Wot 组件解析、UnoCSS 与安全区样式；只调整项目路径/环境变量 | 同名目标文件 |
| manifest.config.ts、pages.config.ts、scripts/create-base-files.js | 同步修改应用名、AppID 配置、页面和 Tab；生成脚本不能再次写回已移除的外卖路由 | 首页、登录、我的、资料、支付页面 |
| src/style、src/styles、通用 layouts | 保留基础样式和 Wot 主题，移除仅用于外卖页面的样式 | 统一的小程序主题和布局 |
| src/components/AppCard.vue、EmptyState.vue | 复用卡片、空状态，按模板主题调整 | 通用组件 |
| src/hooks/useRequest.ts、useScroll.ts 及通用 utils | 检查直接依赖后提取，保留适用行为测试 | 通用交互和工具 |
| src/hooks/useUpload.ts、services/request.ts、services/auth.ts | 复用上传/请求流程，适配新 API、鉴权、错误处理和刷新机制 | 统一请求与头像上传 |
| src/pages/auth/login.vue、src/pages/user/index.vue、edit.vue 及其 logic/test | 提取登录、我的、资料交互，移除租户/门店/邀请/手机号流程，统一 nickName 和头像 fileId | pages/auth/login.vue、pages/my/index.vue、profile.vue |
| src/pages/home/index.vue | 保留可复用布局，首页内容改为通用欢迎文案和功能入口 | pages/home/index.vue |
| services/takeaway.ts 中 requestWechatPayment 及 services/payment.test.ts | 只提取调用 uni.requestPayment 的通用部分与适用测试，重新对接通用支付单 | services/payment.ts 及支付页面 |
| src/stores/session.ts | 提取存储和会话行为；源码实际为 reactive＋本地存储，改为本方案的 Pinia 会话并接入双 Token | stores/session.ts |
| LICENSE | 保留 MIT 许可证和原版权声明；README 说明来源和修改 | miniapp/LICENSE、README.md |

已检查的源锁文件包含：uni-app `3.0.0-4070620250821001`、Vue `3.5.39`、Vite `5.2.8`、Wot UI `2.3.2`、Pinia `2.0.36`、z-paging `2.8.7`。这些是迁入时的依赖基线，不代表已经在本项目验证；优先沿用兼容组合，只有实际验证失败或存在需要修复的问题时才做针对性调整。Wot 的 `latest` 声明改为源锁文件对应的确定版本。

- 保留 UnoCSS、Wot UI、z-paging、dayjs、uni-helper/自动导入及所需图标依赖；z-paging 用于支付记录分页。
- 源 package.json 声明了 alova，但已检查的核心 request/useRequest 使用 uni.request 和 Vue ref；不因声明存在就改写成 alova 请求体系。对 alova、图表、i18n 等依赖先查引用，仅移除本次保留页面确实不使用的部分。
- 不迁入 node_modules、dist、unpackage、编辑器/AI 工作区、真实 env 文件、微信上传私钥及自动上传发布脚本。环境示例重新生成；实际 AppID、域名、店铺标识和源缓存 key 改为本项目配置。
- 不迁入外卖商品、购物车、配送地址、优惠券、邀请佣金、餐饮管理/统计、多租户业务页，以及相应接口与静态素材。首页/我的保留组件样式，但只呈现本次通用模板功能。
- `useUpload` 原实现使用旧上传路径且缺少统一鉴权，`request` 原实现缺少完整刷新链路；复制后必须按本项目上传与会话契约改造，不能直接视为可用。
- 提取时在 `docs/verification/miniapp-template-import.md` 记录来源、保留/适配/排除文件、依赖版本变化与验证结果。该记录不是 Git 提交。

## 4. 现有项目迁移依据

检查依据包括当前 `apps/server/src/common/common.module.ts`、认证与权限模块、文件上传、定时任务、Prisma Schema、seed 和 `.github/workflows/deploy.yml`。

1. 现有 `nest-cli.json` 注册了 config/utils，但 `libs` 目录不存在。实施时建立实际 library 配置并移除无效映射。
2. `CommonModule` 混合数据库、缓存、管理员认证、RBAC、部门数据权限、管理审计和调度。提取基础设施；管理专属能力继续由 `admin-api` 装配。
3. PC 现有接口路径、响应格式 `{ code, data, message }`、管理员数据与权限语义保持兼容。迁移第一阶段不改管理员 Token 协议。
4. `wx-api` 使用 `/wx` 前缀、独立端口和独立认证。推荐开发端口：管理端 3333、小程序接口 3334、Web 5173。
5. 当前运行代码使用 `@Permission(...)`，而 AGENTS/贡献指南写的是 `@RequirePermissions(...)`。新增管理端接口沿用实际 `Permission` 装饰器，迁移文档同步纠正这个已确认差异，不另建一套权限装饰器。
6. 现有 `JobService` 启动会加载系统任务。系统任务仍只在管理应用运行；支付补偿任务仅在 `wx-api` 装配，并有数据库租约防止多实例重复执行。
7. 缓存默认可使用 memory。会员停用和登录会话撤销通过数据库校验保证跨进程生效，不依赖两个应用共享进程内缓存。
8. 小程序通用模板按第 3.1 节直接提取。后端参考代码中的租户、外卖订单和支付校验需要按本项目重新划分；尤其支付通知与退款通知字段不同，需要分别按实施时的微信官方协议核对。

## 5. 功能范围

### 5.1 小程序

| 页面/能力 | 首版内容 | 异常与边界 |
| --- | --- | --- |
| 首页 | 简洁欢迎文案、项目说明、功能入口；允许未登录浏览 | 网络错误可重试，静态说明仍可展示 |
| 登录 | 用户主动发起微信登录；首登自动注册；登录后回到受保护页面 | code 失效重新获取、拒绝/取消、微信网络失败、账号停用 |
| 我的 | 默认头像、昵称、用户编号、资料入口、支付记录、退出登录 | 未登录状态显示登录入口，不请求私有数据 |
| 个人资料 | 昵称编辑、微信头像选择或相册选择、头像上传 | 长度校验、非法图片、取消选择、上传失败、重复点击 |
| 支付示例 | 显示服务端商品名称和固定金额，创建示例支付单并拉起支付 | 取消、失败、超时、重复操作、状态待确认 |
| 支付记录/详情 | 仅查看自己的记录、付款与退款进度、待支付重试、刷新状态 | 他人订单返回资源不存在，不展示内部错误或密钥信息 |
| 会话 | 保存 Token，刷新、到期跳转、退出清理、页面守卫 | 并发 401 只刷新一次；只重放一次；退出后不能被迟到响应重新登录 |

首页和“我的”为底部两个 Tab。支付示例及记录作为二级页面，首版不新增内容管理系统。

昵称统一使用 `nickName`，去除首尾空白后 1–30 字符，数据库、DTO、页面保持一致。头像通过服务端文件 ID 关联，不接收任意客户端 URL 作为已上传文件。

### 5.2 PC 管理端新增

- **小程序用户**：分页、昵称/用户编号/状态筛选，详情、启用/停用、管理员备注。
- 用户由微信登录创建，不提供手工填写 OpenID 创建账号的功能。
- 停用用户立即阻止新登录、Token 刷新及后续受保护请求；同时撤销已有会话。启用后需要重新登录。
- **支付记录**：分页、用户/订单号/渠道/支付与退款状态筛选、详情、主动同步微信状态。
- **全额退款**：对已确认付款且未成功退款的订单发起退款；填写原因、二次确认金额，显示提交中、处理中、成功和异常。
- 不允许通过后台修改支付金额、OpenID、微信交易号或直接把支付/退款状态改为成功。
- 支付与会员数据是该应用的业务资源，首版管理权限通过明确 RBAC 控制；不把会员 ID 当成管理员创建人，也不强行套现有部门数据范围。
- 用户及支付记录不提供硬删除，避免丢失支付归属与审计链。

## 6. 数据模型

所有新增字段补 `///` 注释，字段使用 camelCase，数据库列使用 `@map`；通过新增 Prisma migration 管理。既有 migration 内容与管理员数据不改写。

| 模型 | 关键字段与约束 | 职责 |
| --- | --- | --- |
| `WxUser` | `id`、`provider`、`appId`、`openId`、可空 `unionId`、`nickName`、可空 `avatarFileId`、`status`、可空 `remark`、`tokenVersion`、`lastLoginAt`、创建/更新时间；唯一 `(provider, appId, openId)`，状态和创建时间索引 | 与 `SysUser` 独立的用户身份；`unionId` 不作为必有字段或唯一登录凭据 |
| `WxSession` | `id`、`wxUserId`、`refreshTokenHash`、`expiresAt`、可空 `revokedAt`、创建/更新时间；用户/有效期索引 | 可撤销登录会话；刷新令牌只存摘要 |
| `WxFile` | `id`、`wxUserId`、存储 `key`、`url`、`mime`、`size`、创建时间；`key` 唯一、用户索引 | 用户上传头像的归属，不复用管理员 `FileUpload.createById` |
| `PayOrder` | `id`、`outTradeNo` 唯一、`wxUserId`、`provider`、`appId`、`mchId`、`payerOpenId`、`subject`、`amountCents`、`currency`、`status`、可空且唯一 `transactionId`、`requestKey`、`requestHash`、可空 `prepayId`、`expiresAt`、可空 `paidAt/closedAt`、`nextSyncAt`、`syncAttempts`、`leaseOwner/leaseUntil`、时间戳；唯一 `(wxUserId, requestKey)` | 首版示例交易本身，金额快照及微信交易关联 |
| `PayRefund` | `id`、`payOrderId` 唯一、`outRefundNo` 唯一、可空且唯一 `refundId`、`amountCents`、`status`、`reason`、`requestedById`、`requestKey`、`requestHash`、可空 `refundedAt`、`nextSyncAt`、`syncAttempts`、`leaseOwner/leaseUntil`、时间戳 | 首版每单最多一笔全额退款，保留稳定退款单号重试和查证 |
| `PayNotification` | `id`、`provider`、`eventId`、`eventType`、`resourceNo`、`payloadHash`、`processedAt`、创建时间；唯一 `(provider, eventId)` | 经过验证的通知去重记录，与状态更新放入同一个数据库事务 |

数据库长度约束：身份编号最多 128 字符，昵称 30、备注 500、订单标题 127、退款原因 80、存储 URL 512、文件 key 255。商户订单号与退款单号使用服务端生成的最多 32 位安全字符；Token 摘要使用 SHA-256 十六进制的 64 字符。金额使用正整数“分”，`currency` 首版固定 `CNY`，金额上限按 DTO、数据库整数范围和微信协议共同约束。

- `provider` 明确区分 `wechat` 和 `mock`；订单以创建时的渠道和账号快照为准，不能根据当前环境变量随意切换。
- 头像外键可空，默认头像随小程序静态资源提供。写资料时只能绑定自己上传的 `WxFile`。
- 支付、退款和用户关系设置为限制删除，不能级联删除交易记录。
- `WxUser.status` 复用现有 `enableStatus` 字典（`0` 启用、`1` 停用）。支付/退款协议状态属于程序状态机；PC 展示使用 seed 的字典映射，字典标签修改不能改变状态流转。
- 首版不采集手机号；手机号绑定依赖额外微信能力，不作为登录前置条件。

## 7. 认证、资料与上传

### 7.1 登录与会话

真实链路：`uni.login` → `POST /wx/auth/login` 发送 `{ code }` → 服务端调用微信换取 OpenID → 按唯一键 upsert 用户 → 创建会话 → 返回短期 accessToken、refreshToken 与安全用户资料。

- AppID 来自服务端配置。客户端的 `userId/openId/unionId/appId` 不能决定真实登录身份。
- 并发首次登录由唯一约束和 upsert/唯一冲突重读处理，不生成重复用户。
- 微信 `session_key`、AppSecret 不写日志、不返回前端。微信换码错误保留可诊断分类，客户端返回可理解错误。
- `wx-api` 使用独立 JWT 密钥及 `issuer=nva-wx`、`audience=nva-miniapp`，校验 `sub/sid/tokenVersion/type`。管理员 Token 与用户 Token 互相不能访问对方接口。
- accessToken 默认 30 分钟；refreshToken 默认 7 天。刷新采用数据库原子比较旧摘要、检查未撤销与未过期、更新新摘要；旧 refreshToken 不能再次成功刷新。
- 每个用户受保护请求检查用户启用状态、会话撤销状态与 tokenVersion；退出撤销当前会话，后台停用撤销所有会话并递增版本。
- 默认小程序一个设备一个会话，允许多个合法设备同时登录；不复用 PC 当前单 Token 缓存规则。
- 调用链显式传递 `CurrentWxUser`；不引入 AsyncLocalStorage 隐式身份。

```ts
export type CurrentWxUser = {
  id: string;
  sessionId: string;
  provider: 'wechat' | 'mock';
  appId: string;
  tokenVersion: number;
};
```

### 7.2 上传

- `POST /wx/files/avatar` 只接受当前用户头像，允许 JPEG/PNG/WebP，最大 2 MB；检查文件头及可解码性，不能只相信扩展名或 MIME。
- 存储 key 使用服务端随机名称和用户目录，上传返回 `fileId/url`；资料更新提交 `avatarFileId`。
- 存储成功而写数据库失败时清理此次孤立文件；资料更新失败保留原头像。
- 两个应用共用本地文件时必须配置同一个持久化绝对路径和公共访问 URL；不同主机使用共享存储或 OSS。
- 后台预览头像与小程序使用相同地址；小程序需配置合法上传/下载域名。

## 8. 支付与全额退款

### 8.1 支付示例

服务端提供一项“模板支付体验”及固定金额，开发示例默认为 1 分。真实模式通过服务端 `PAY_DEMO_AMOUNT_CENTS` 配置合法金额，界面明确展示真实扣款金额。客户端只提交商品编码 `template-demo` 和幂等键，不提交价格、商户号或付款人 OpenID。

金额和标题在创建订单时写入快照；再次支付同一订单必须使用相同快照。同一用户相同幂等键返回同一订单，若请求内容不同则返回冲突。已有订单提供重新获取支付参数的入口，避免付款取消后重复创建订单。

### 8.2 状态规则

```text
支付：CREATED → PAYING → PAID
        └──────────────→ CLOSED（微信确认关单/确认未生成交易后）
退款：PENDING → PROCESSING → SUCCESS
         └──→ FAILED       └→ CLOSED / ABNORMAL
```

- 用户取消支付、前端超时或网络断开不代表订单已关闭。
- 微信请求超时属于结果不确定；保留订单号，先查询再决定重试。禁止创建新订单号掩盖不确定的原交易。
- 支付参数默认有效窗口 15 分钟，并与微信下单的失效时间一致。超期先查微信状态，再关单；并发付款与关单以微信确认结果为准。
- `PAID` 是支付成功事实，退款成功仍保留该事实，通过关联退款状态显示“已退款”。重复/迟到通知不得将成功回退为等待、关闭或失败。
- 发现本地 CLOSED 与微信 SUCCESS 冲突时，以通过完整校验的微信成功事实进行修复并记录异常，不能忽略实际扣款。
- 微信 SDK 的返回结构与错误码通过独立 adapter 标准化；SDK 的 2xx 仅表示请求被处理，不能一律视为用户付款或退款到账。

### 8.3 支付通知与查询

- `wx-api` 启用 raw body，微信签名校验必须使用原始请求字节，不能用重新序列化后的 JSON。
- 校验通知签名、时间窗口、平台证书序列号或公钥 ID，使用 API v3 密钥解密；支持明确的密钥配置模式和轮换说明。
- 支付通知验证商户号、AppID、订单号、交易号、金额、币种和付款人，全部匹配本地订单后才更新。
- 退款通知按退款协议校验商户、退款单号、原交易关联、退款金额及原支付金额；不能强制校验协议未承诺存在的字段。
- `PayNotification` 去重与业务更新在同一事务中执行，已成功处理的重复通知返回成功。数据库失败返回可重试失败，不先返回成功再异步落库。
- 微信回调不走业务响应包装，成功使用协议要求的 HTTP 200/204，失败使用对应非 2xx 与协议错误体；单独处理 Filter、限流与日志，不被全局业务过滤器改写。
- 回调不要求用户 JWT，使用微信签名认证；用户被停用后仍处理已发生交易的付款/退款通知。
- `uni.requestPayment` 成功回调后只显示“确认支付结果”，调用服务端查询。前端每 2 秒查询一次，最多 10 次，超时后显示待确认并支持再次刷新。
- 用户查询、后台同步和定时补偿共用同一个状态归并方法；仅查自己的订单，查询微信受限流和最小同步间隔约束。

### 8.4 全额退款

1. 管理员经过 `wx:payment:refund` 权限校验，提交订单 ID、原因与幂等键。
2. 服务端确认订单已付款且无成功退款，通过 `PayRefund.payOrderId` 唯一约束建立一笔退款，金额读取原单，调用者不能指定。
3. 退款记录先落库再调用微信，固定使用同一 `outRefundNo`；网络超时通过查询恢复，不重复生成退款单。
4. 接口受理返回后显示处理中，只有可信回调或主动查询确认 SUCCESS 才显示成功。
5. 确定未受理且可重试的失败，可通过“重试退款”复用原退款单号；重试前先查微信。微信已关闭/异常的退款保留异常状态及处理说明，不自动换单号再扣退款额度。
6. 用户支付详情同步显示退款进度，退款金额始终等于原订单金额。

### 8.5 补偿与故障恢复

- `wx-api` 每 60 秒扫描到期未确认支付、退款；每轮最多 50 条，使用数据库带过期时间的租约原子抢占。
- 外部请求放在数据库事务之外；短事务只更新状态及租约。进程中断后租约到期由后续实例恢复。
- 重试间隔依次为 1、2、5、15、30 分钟，最多 10 次，之后保留待确认/异常状态并提供后台主动同步入口。
- 同步微信的结果与回调走相同的校验与幂等更新路径。租约不能替代状态条件和唯一约束。
- 支付演示适配器、真实微信适配器分别处理各自订单。真实环境不处理演示交易为真实扣款。

## 9. 首版接口与权限

以下是目标接口，不改变既有 PC 接口。

| 方法与路径 | 功能 | 访问要求 |
| --- | --- | --- |
| `GET /wx/home` | 首页静态文案、公开功能开关 | 公开，不返回密钥或配置缺失字段详情 |
| `POST /wx/auth/login` | 微信 code 登录 | 公开＋限流 |
| `POST /wx/auth/mock-login` | 固定演示身份登录 | 仅显式开发/测试 mock 模式注册＋限流 |
| `POST /wx/auth/refresh` | 刷新会话 | 刷新凭据＋限流 |
| `POST /wx/auth/logout` | 撤销当前会话 | 当前用户 |
| `GET /wx/users/me` | 安全用户资料 | 当前用户 |
| `PUT /wx/users/me` | 修改昵称、头像 | 当前用户，DTO 仅允许资料字段 |
| `POST /wx/files/avatar` | 上传头像 | 当前用户 |
| `GET /wx/payments/product` | 示例商品、服务端价格、支付是否可用 | 公开 |
| `POST /wx/payments` | 创建订单 | 当前用户＋`Idempotency-Key` |
| `POST /wx/payments/:id/prepay` | 获取/重新获取支付参数 | 当前用户拥有订单 |
| `GET /wx/payments` | 自己的支付记录 | 当前用户 |
| `GET /wx/payments/:id` | 本地订单和退款状态 | 当前用户拥有订单 |
| `POST /wx/payments/:id/sync` | 主动核对微信状态 | 当前用户拥有订单＋限流 |
| `POST /wx/payments/:id/mock-result` | 演示成功/取消/失败/待确认 | 仅开发/测试 mock 模式注册＋本人 mock 订单 |
| `POST /wx/payments/notify` | 微信支付通知 | 微信签名 |
| `POST /wx/payments/refunds/notify` | 微信退款通知 | 微信签名 |
| `GET /wx-user`、`GET /wx-user/:id` | PC 用户列表、详情 | `wx:user:list`、`wx:user:detail` |
| `PUT /wx-user/:id/status` | PC 用户启停 | `wx:user:status` |
| `PUT /wx-user/:id/remark` | PC 管理备注 | `wx:user:update` |
| `GET /wx-payment`、`GET /wx-payment/:id` | PC 支付列表、详情 | `wx:payment:list`、`wx:payment:detail` |
| `POST /wx-payment/:id/sync` | PC 同步支付/退款结果 | `wx:payment:sync` |
| `POST /wx-payment/:id/refund` | PC 全额退款及安全重试 | `wx:payment:refund`＋`Idempotency-Key` |

演示支付结果接口接收固定集合 success/cancel/fail/pending；仅 success 经模拟渠道状态归并确认付款，其余不能直接关闭订单。用户退出或切换到真实模式后，不能通过该入口修改真实交易。生产模式不注册两个演示接口，直接返回 404。

PC 菜单根节点为“小程序”，子项为“用户管理”“支付记录”。按钮、Controller 和 seed 权限标识一致。资料接口不得暴露 OpenID、UnionID、会话摘要；管理页面也只展示业务必要字段。

`@Public()` 仅放开微信登录/公开信息/已单独验签的通知。测试必须证明 wx Token 无法访问管理员接口，管理员 Token 无法访问用户私有接口，以及用户 A 无法读写用户 B 的资料、头像和订单。

## 10. 配置与运行

### 10.1 配置划分

- `server/.env`：统一配置文件，包含数据库、基础缓存、管理员 JWT、现有上传，以及 `WX_API_PORT`、`WX_JWT_SECRET`、`WX_AUTH_MODE`、`WX_PAY_MODE`、微信和支付参数；兼容当前 PC 的变量名。
- `WX_AUTH_MODE=wechat|mock`；`WX_PAY_MODE=disabled|wechat|mock`。
- `server/.env.example` 默认真实登录模式、支付 disabled；显式 `dev:demo` 命令覆盖为 mock，仅开发/测试可用。
- 独立启动 admin-api 时不加载也不校验微信配置；user-api 按启用能力验证配置。
- PC 支付管理调用共享 payment 模块。支付 disabled 时可看历史记录，退款/同步入口不可执行；真实退款开启时 admin-api 必须加载并校验支付凭据，但无需因此强制启用整个 wx-api。
- 微信参数：`WX_APP_ID`、`WX_APP_SECRET`。微信身份返回的数据使用该 AppID 归属。
- 支付参数：`WX_PAY_MCH_ID`、`WX_PAY_CERT_SERIAL_NO`、`WX_PAY_PRIVATE_KEY_PATH`、`WX_PAY_API_V3_KEY`、`WX_PAY_VERIFY_MODE=public-key|certificate`、对应验证公钥路径与 ID 或平台证书路径、`WX_PAY_NOTIFY_URL`、`WX_REFUND_NOTIFY_URL`、`PAY_DEMO_AMOUNT_CENTS`。
- 私钥/证书按文件挂载，所有示例只写占位说明，不写实际值；验证材料选择和更新按微信文档说明。
- 小程序只配置公开 AppID、API base URL 和展示配置，绝不包含 AppSecret 或支付私钥。小程序运行模式由后端公开能力结果及显式构建模式共同约束。
- 演示环境、真实开发环境、生产环境使用独立数据库/存储配置；表中的 provider 防止误用，不能代替环境隔离。

### 10.2 目标命令

```bash
# 三个工程分别安装；根目录脚本只使用 Node 内置模块
pnpm --dir server install
pnpm --dir web install
pnpm --dir miniapp install

# 数据库只从 server 管理
pnpm --dir server db:g
pnpm --dir server db:d
pnpm --dir server seed

# 默认仅 PC；不会强制要求微信配置
pnpm dev

# 显式演示：管理 API、wx API、Web、小程序编译进程
pnpm dev:demo

# 使用真实微信配置，分别启动
pnpm --dir server dev:admin
pnpm --dir server dev:wx
pnpm --dir web dev
pnpm --dir miniapp dev:mp-weixin
```

`dev:demo` 必须把 mock 模式一致传给两个后端，保证后台模拟退款可工作。小程序构建结果仍需要导入微信开发者工具，启动脚本不擅自创建可见 GUI 进程。

统一支持 Node.js 22（至少 22.12）和 pnpm 10；实施时验证所选 uni-app 版本，固定各工程 packageManager 与精确的框架兼容版本，不沿用参考项目的 `latest` 依赖。

## 11. 发布与数据库迁移

- 管理端与 wx-api 分别构建、生成独立发布目录、配置独立运行进程。构建一个应用不得清空另一个应用的产物。
- 运行时依赖同属后端 package；独立发布指独立进程和发布产物，不承诺两套独立的 Nest 依赖版本。
- migration 只执行一次，先做兼容性新增，再发布服务；不在两个服务启动时各自迁移。
- 生产部署不重复运行会覆盖现有数据的全量 seed。新增菜单/字典使用独立、幂等、保留已有配置的初始化步骤。
- 新增表不回填管理员为会员；老管理员数据原样保留。
- 回退应用版本时保留新增表和已发生交易记录，不通过删表回退支付数据。
- 未完成订单或退款仍需要旧版本/兼容版本回调和补偿处理，不能简单停掉支付处理服务后宣称回退完成。
- 文档提供仅 PC、完整演示、真实微信三条部署路径，并说明域名、回调地址、AppID 与商户关联、密钥挂载和开发者工具导入。

## 12. 验收矩阵

| 范围 | 最低验收 |
| --- | --- |
| 目录迁移 | 原有 server/Web 测试与构建结果可对比；独立干净安装不依赖根 node_modules |
| Nest 双应用 | 单独启动、单独构建，互不加载对方 Controller/Guard；两个构建产物同时存在并能启动 |
| 用户登录 | 首次注册、重复登录、并发注册、错误 code、过期 Token、刷新重放、退出、停用即时生效 |
| 用户资料 | 昵称长度、默认头像、有效上传、伪造图片、超限、他人 fileId、更新失败保留原资料 |
| 小程序交互 | 未登录浏览、登录回跳、资料回显、并发请求刷新、重复点击、退出后的迟到响应 |
| 权限隔离 | 管理员/会员 Token 互斥；他人订单、头像、资料不可访问；后台菜单/按钮/API 权限一致 |
| 支付 | 金额防篡改、幂等冲突、并发下单、支付取消、拉起失败、网络不确定、重复/乱序通知、查单恢复 |
| 回调协议 | 原始字节验签、错误签名、错误金额/商户/付款人、错误公钥标识、解密失败、数据库失败重试、协议原始响应 |
| 退款 | 未付款拒绝、全额校验、并发发起仅一笔、重复通知、超时后查证、异常状态可见、到账状态不误报 |
| 恢复任务 | 双实例抢占、租约到期恢复、任务重启、限次退避、手工同步与回调竞争 |
| 开箱使用 | 无微信凭据演示可用；PC 单独可用；真实配置不齐错误清晰；生产禁止 mock |
| 真实验收 | 自有 AppID 真机登录/头像；授权小额真付、支付回调、后台全退、退款回调/查询及到账核对 |

本方案要求自动化验证实际行为；不为纯文件移动增加仅检查路径字符串的测试。真实付费验收执行前再次确认测试环境、订单和金额，不能仅凭“实现支付”就自动发起扣款。

## 13. 实施顺序与交付

1. 基线记录、工程平铺和独立依赖安装。
2. Nest 多应用与公共基础库，PC 兼容回归。
3. 新增 Schema、独立会员身份、会话、资料与头像。
4. 提取 take-away 小程序模板及适用依赖，精简业务并联通用户链路。
5. 支付与全额退款、通知校验、恢复任务。
6. PC 用户/支付管理、权限及字典初始化。
7. 演示环境、真实微信接入文档、CI/部署更新和完整验收。

每个阶段按 Schema（如适用）→ Red → Green → Refactor → 验证推进并汇报。只有用户要求逐阶段确认时暂停；本轮没有任何提交、推送、部署或真实扣款的自动步骤。

执行任务、文件与命令见 [实施计划](../plans/2026-10-29-wx-miniapp-template-plan.md)。
