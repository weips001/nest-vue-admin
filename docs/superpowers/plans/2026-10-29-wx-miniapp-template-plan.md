# 微信小程序通用模板实施计划

> 执行者：使用 executing-plans 按任务顺序实施；每项使用复选框记录。用户明确要求整个过程中不做 Git 提交、推送或合并，任何通用技能中的提交步骤均不适用。当前计划已执行，下面的命令和限制以最终验证记录为准。

**Goal：** 在保留 PC 后台能力的同时，完成独立 wx-api、用户表、微信登录、头像昵称、首页、支付记录、微信支付与后台全额退款。

**Architecture：** 根目录平铺 server/web/miniapp，分别安装依赖并维护锁文件。server 使用 Nest workspace 的 admin-api、wx-api 和共享 libraries，共用一份 Prisma Schema 与迁移。用户身份与管理员隔离，支付业务通过应用入口授权后调用共享模块。

**Tech Stack：** NestJS 11、Prisma 6/MySQL、Vue 3/Element Plus、uni-app/Vue 3/TypeScript/Pinia/Wot UI、Jest/Vitest、微信小程序登录及微信支付 API v3。

**设计依据：** [完整设计](../specs/2026-10-29-wx-miniapp-template-design.md)。支付范围已由用户确认包含后台全额退款。

---

## 执行约束与任务依赖

- 不执行 `git add`、`git commit`、`git push`、`git merge`；文档也不提交。不自动切换分支或发布。
- 所有文本读写显式 UTF-8，新文件使用 LF；保留现有用户改动。
- 阶段完成后报告修改、验证和阻塞；用户未要求逐阶段批准，不因为阶段切换自动暂停。
- 只有目录迁移不需要虚构业务失败测试。新增业务按 Schema → Red → Green → Refactor 推进，记录 Red/Green 命令和结果。
- 仅在临时测试数据库创建/迁移测试数据。命令必须明确目标为开发/测试，禁止对未知数据库执行 reset 或清库。
- 真实微信扣款与退款验收需要届时确认具体测试订单和金额；本计划不构成自动发起真实扣款的授权。

顺序：T01 → T02 → T03 → T04 → T05 → T06 → T07 → T08 → T09 → T10 → T11 → T12 → T13。

## T01：记录迁移前基线

**读取：** 根 package.json/pnpm-workspace.yaml、apps/server 与 apps/web 的 package.json、nest-cli/tsconfig/Jest/Vite、CI、AGENTS、README、CONTRIBUTING、OPTIMIZATION_ROADMAP。

**新建：** `docs/verification/wx-template-baseline.md`。

- [ ] 记录 `git status --short`、当前分支、Node/pnpm 版本，确认没有覆盖他人修改。
- [ ] 记录现有工作区安装的框架版本；后端保持 Nest 11/Prisma 6，结构迁移阶段不同时升级框架。
- [ ] 运行下面的现有验证并逐项记录退出码；已存在失败列出路径与原因，不将其伪装成迁移造成，也不静默扩大修复范围。

```bash
pnpm --filter server test --runInBand
pnpm --filter server build
pnpm --filter web test:run
pnpm --filter web type-check
pnpm --filter web build
```

- [ ] 记录 PC 登录、角色菜单、数据权限、字典、上传、任务的测试覆盖和现有响应约定。
- [ ] 核对源码使用 `@Permission` 与 AGENTS 文档的差异，按设计保留源码实现并同步文档。

**出口：** 有可复核的迁移前结果；后续阶段可比较，而非要求凭空证明当前所有测试一定通过。

## T02：平铺工程与拆分依赖

**移动：** `apps/web/ → web/`、`apps/server/ → server/`。

**修改：** 根 `package.json`、`.gitignore`、`.github/workflows/deploy.yml`、README/CONTRIBUTING/AGENTS、`web/package.json`、`server/package.json`。

**新增：** `server/pnpm-lock.yaml`、`web/pnpm-lock.yaml`、`scripts/dev.mjs`、`scripts/dev.test.mjs`。

**移除：** 完成迁移后移除根 pnpm-workspace.yaml；根无依赖时移除其锁文件。清理旧 apps 目录前确认无遗留文件。

- [ ] 用原生 PowerShell Move-Item 移动已核实的绝对目录；不要将路径拼接后交给另一种 shell 执行。保留环境文件与本地资源，避免复制生成物到 Git。
- [ ] 将实际使用的根 ESLint、Prettier、TypeScript 配置/插件依赖分别声明到子工程；梳理原 root pnpm overrides 的影响。
- [ ] 从原锁文件已解析版本生成独立锁文件，核对依赖差异，避免无关批量更新。不要把原 workspace 锁文件直接复制后当作独立锁文件交付。
- [x] 根脚本通过 `pnpm --dir` 调度；`dev` 启动全部开发服务，`dev:admin` 和 `dev:wx` 分别启动 PC 与小程序开发服务。
- [ ] 先为脚本的子进程异常、退出码传递、Ctrl+C 关闭全部子进程编写失败测试，再实现 Windows/Linux 兼容启动与退出。
- [ ] 更新当前阶段的 CI 路径，保持现有单后端可构建，不提前加入未存在的小程序任务。
- [ ] 在临时目录分别做 server/Web 干净安装与构建，证明不依赖根 node_modules。
- [ ] 按 AGENTS 更新规则和 README 命令；只修正文档涉及的真实路径，历史方案文档保留历史语境。

```bash
node --test scripts/dev.test.mjs
pnpm --dir server test --runInBand
pnpm --dir server build
pnpm --dir web test:run
pnpm --dir web type-check
pnpm --dir web build
```

**出口：** 仅工程位置和依赖边界改变，现有 PC 可以启动与构建。

## T03：转换 Nest workspace 并抽离基础库

**移动：** `server/src/ → server/apps/admin-api/src/`、`server/test/ → server/apps/admin-api/test/`。

**新增：** `server/apps/admin-api/tsconfig.app.json`、`server/apps/admin-api/jest.config.cjs`；`server/libs/{config,database,common,cache,storage,utils}/src/` 下模块、index.ts、各 library 的 tsconfig.lib.json；`server/libs/jest.config.cjs`；`scripts/check-boundaries.mjs`。

**修改：** server/nest-cli.json、tsconfig.json、tsconfig.build.json、package.json、Jest 配置、eslint.config.mjs、原 CommonModule 与引用方。

- [ ] 把 admin-api 注册为默认 Nest application，保留原 PC 路由和业务响应。
- [ ] 建立明确的 `@app/*` 公共别名，应用的 `@/*` 只映射自己的 src。
- [ ] 先补 CommonModule 装配回归测试，证明公共基础模块本身不注册员工 Guard、审计与调度。
- [ ] 按 config → common/utils → database/cache/storage 的依赖顺序提取已有实现和测试；库不引用应用。
- [ ] 将 Prisma 日志注册放到唯一的数据库模块生命周期中；每个进程只注册一次。
- [ ] 管理员 AuthService、PermissionGuard、DataScopeService、ActionInterceptor、系统任务仍在 admin-api。
- [ ] 设置 Jest projects 的 displayName 为 admin-api/shared，test:admin 与 test:shared 选择对应项目；测试也不使用全局管理端路径别名解析公共库。
- [ ] 边界检查覆盖源码 import/export、动态 import 和 TypeScript 路径别名，至少拒绝 libs → apps 与应用间直接引用。
- [ ] 调整 Nest 构建清理范围为应用自身产物，避免全局 deleteOutDir 清空其他应用。

```bash
node scripts/check-boundaries.mjs
pnpm --dir server test:admin --runInBand
pnpm --dir server test:shared --runInBand
pnpm --dir server build:admin
```

**出口：** PC 回归与 T01 可对比；公共库不携带管理员上下文。

## T04：创建 wx-api 与按能力加载配置

**新增：** `server/apps/wx-api/src/{main.ts,app.module.ts}`、`health/health.controller.ts`、`home/home.controller.ts`、`tsconfig.app.json`、`jest.config.cjs`；`server/libs/config/src/{base.config.ts,admin.config.ts,wx.config.ts,payment.config.ts,config.validation.spec.ts}`；`server/.env.example`。

**修改：** Nest projects、server/package.json、Jest root projects、根启动脚本。

- [ ] 先编写配置测试：只启 admin 无微信变量可启动；支付 disabled 不要求商户参数；真实支付缺必要参数拒绝启用；生产环境拒绝 mock。
- [ ] 实现显式应用配置加载，保持 admin 原变量兼容，wx 使用独立端口 3334 和 `/wx` 前缀。
- [ ] 添加开发 Swagger、健康检查和公开首页信息；公开返回只含功能是否可用，不返回内部配置或缺失密钥详情。
- [ ] 建立 wx 默认拒绝未认证请求的 Guard 装配位置；在 T06 实现真实策略前，私有接口不得临时裸露。
- [ ] admin 支付操作按启用开关单独装配配置，避免引入用户登录等无关必需参数。
- [ ] 增加两个构建顺序的测试：先 admin 后 wx、先 wx 后 admin，两份 dist 产物都存在并可以各自启动。

目标命令：`dev:admin`、`dev:wx`、`build:admin`、`build:wx`、`test:admin`、`test:wx`、`test:shared`；`server/build` 构建两应用，`server/test` 执行全部单元测试。

**出口：** 两服务能分别启动，wx 暂时只有公开首页和健康信息。

## T05：用户、会话与头像 Schema

**新增模型：** WxUser、WxSession、WxFile，字段/长度/索引/约束按设计第 6 节。

**修改：** `server/prisma/schema.prisma`；新增带实际时间戳的 `wx_member` migration，不编辑历史 migration。

**新增：** `server/libs/member/src/{member.module.ts,member.service.ts,member.service.spec.ts,session.service.ts,session.service.spec.ts,avatar.service.ts,avatar.service.spec.ts,index.ts}`；`server/test/integration/member.integration.spec.ts`。

- [ ] Schema 阶段先列出唯一身份、并发创建、归属校验、停用撤销、刷新令牌竞争等测试大纲。
- [ ] 在独立测试数据库生成并检查 migration，确认只新增模型，不重命名 SysUser 或修改历史管理员数据。
- [ ] Red：使用 Prisma mock 写服务测试；使用 MySQL 集成测试验证复合唯一键和并发更新效果。
- [ ] Green：会员使用 `(provider, appId, openId)` 唯一身份，处理唯一冲突并重读；安全资料返回不包含 OpenID 和会话摘要。
- [ ] 实现停用时原子更新状态、递增 tokenVersion、撤销所有会话；启用不恢复旧会话。
- [ ] 实现头像 key、mime、size 及用户归属记录，与管理员 FileUpload 完全分开。
- [ ] Refactor：仅抽取会员服务内确有重复的业务判断，保持 CurrentWxUser 显式传递。

```bash
pnpm --dir server exec prisma validate
pnpm --dir server db:g
pnpm --dir server test:shared --runInBand
pnpm --dir server test:integration --runInBand
```

test:integration 必须在启动时要求独立 TEST_DATABASE_URL；缺失时报告未运行，禁止自动复用生产 DATABASE_URL。

## T06：微信登录、会话刷新与个人资料接口

**新增：** `server/libs/wechat/src/{wechat.module.ts,mini-program.client.ts,mini-program.client.spec.ts,index.ts}`；`server/apps/wx-api/src/common/{guards/wx-auth.guard.ts,decorators/wx-user.decorator.ts,types/wx-user.type.ts}`；`server/apps/wx-api/src/modules/{auth,user,upload}/` 各 module/controller/service/dto 与测试；`server/apps/wx-api/test/auth-isolation.e2e-spec.ts`。

- [ ] 定义登录 DTO `{ code: string }`、资料 DTO `{ nickName?: string, avatarFileId?: string }`；不接受身份、状态、余额或权限字段。
- [ ] Red：code 无效/超时、并发首登、停用、两种 Token 互斥、刷新旧令牌重放、退出后访问、用户 A 引用用户 B 文件。
- [ ] 包装微信换码调用，固定服务端 AppID，设置请求超时，错误不泄露 AppSecret/session_key。
- [ ] JWT 校验 sub/sid/type/tokenVersion/issuer/audience；refreshToken 摘要通过数据库条件更新做一次性轮换。
- [ ] 头像上传按设计验证真实图片、2 MB 限制、存储失败、落库失败清理；DTO 只接受本人的 fileId。
- [ ] 登录、刷新、上传增加独立限流。微信登录 code、Token、请求 Authorization 从日志中脱敏。
- [ ] 用户接口沿用统一业务响应；业务失败在小程序封装中同时按 HTTP 状态及 code 处理。
- [ ] 增加只在显式开发/测试 mock 模式注册的 POST /wx/auth/mock-login 演示登录入口，演示身份映射为固定服务端测试身份，不接受客户端冒充任意真实会员。

```ts
// 归属测试应覆盖拒绝行为，而非只断言某个 ORM 方法被调用。
expect(await requestWxAs(userA).get(`/wx/payments/${orderOwnedByB.id}`))
  .toMatchObject({ status: 404 });
// 上述 HTTP 测试在 T08 支付接口存在后执行；资料和头像在本阶段同样验证。
```

测试辅助 requestWxAs 在 wx-api/test/helpers/auth.ts 创建，使用测试密钥签发会话，并在独立测试数据库建立对应用户；不会调用真实微信。

**出口：** 用户 API 可测试，默认权限拒绝逻辑完整；真实登录仍需自有 AppID 联调。

## T07：提取 take-away 小程序模板并适配

**来源：** `F:/nestjs/workspace/take-away/miniapp`，只读；精确提取清单见设计第 3.1 节。

**新增记录：** `docs/verification/miniapp-template-import.md`。

**提取并适配：** `miniapp/package.json`、pnpm-lock.yaml、tsconfig.json、vite.config.ts、manifest.config.ts、pages.config.ts、vitest.config.ts、env 示例、src/main.ts、App.vue；设计目录中所有页面；`src/services/{request.ts,auth.ts,user.ts,home.ts}`；`src/stores/session.ts`；`src/utils/navigation.ts` 及对应测试。

- [ ] 按设计第 3.1 节整理源文件白名单，复制源码、工程配置、许可证和必要资源到目标 miniapp；源项目不改动，不整目录复制生成物、密钥或 env。
- [ ] 沿用源锁文件已解析的 uni-app/Vue/Vite/Wot/UnoCSS 等依赖组合；移除不再被保留代码使用的业务依赖后更新目标锁文件，不顺带全量升级。
- [ ] 记录 Wot UI 2.3.2、z-paging 2.8.7 等基线，保留 WotResolver、UnoCSS、安全区及 uni-helper 插件；支付记录使用 z-paging。
- [ ] 同步清理 pages.config.ts 与 scripts/create-base-files.js 中的外卖路由和 Tab，避免安装 prepare 或开发 predev 再生成旧页面。
- [ ] 提取 AppCard/EmptyState、通用布局样式、登录/我的/资料页面逻辑和相应测试；user 路径调整为本方案 my 路径，修正所有回跳地址。
- [ ] 请求与会话清理 tenantId/shopId/inviterId/appPerms 等业务字段，缓存 key 改为本项目命名；源码 reactive 会话按本方案改为 Pinia，保留合理交互行为。
- [ ] services/takeaway.ts 只提取 requestWechatPayment 等通用支付封装及对应测试，新的支付/退款状态和接口按本方案接入。
- [ ] 处理源码 useUpload 的旧路径、缺失鉴权、错误码判断，以及 request 的刷新/HTTP 错误处理；不能仅靠重命名接口完成适配。
- [ ] 保留 miniapp/LICENSE 中原 MIT 版权声明，README 说明 unibest/take-away 来源；默认头像和首页图标只使用许可明确的通用素材。
- [ ] 锁定 uni-app 相关包一致版本；不使用 latest 作为模板依赖版本。
- [ ] Red：并发 401 只刷新一次、一次重试上限、refresh 失败清理、登出期间迟到响应不得恢复会话、非法回跳路径拒绝。
- [ ] 实现 uni.request/uni.uploadFile 的统一鉴权和错误处理；重试上传需要可读本地文件，失败时明确提示重新选择。
- [ ] 基于提取页面形成首页/我的 Tab、登录页、个人资料页；首页替换为简单通用文案，读取新后端返回并通过 Pinia storeToRefs 使用状态。
- [ ] 使用微信头像选择能力及普通选图回退；昵称输入 30 字符，保存按钮有 loading 和防重复提交。
- [ ] 演示标识由运行模式控制，真实版隐藏演示登录入口；前端包不含任何商户秘密。
- [ ] 检查目标源码及构建生成的页面配置，确认无外卖路由、源服务地址和租户/门店/邀请缓存依赖；不输出任何发现的秘密值。
- [ ] 运行 Vitest、类型检查和微信小程序构建，随后在开发者工具验证页面跳转、顶部安全区、Tab 与头像预览；在导入记录中列出实际复用文件和适配结果。

```bash
pnpm --dir miniapp test:run
pnpm --dir miniapp type-check
pnpm --dir miniapp build:mp-weixin
```

**出口：** 首页、登录、我的、头像昵称闭环可运行，未登录首页可访问。

## T08：支付 Schema、订单与渠道适配

**新增模型：** PayOrder、PayRefund、PayNotification；新增 `wx_payment` migration。

**新增：** `server/libs/payment/src/{payment.module.ts,payment.types.ts,payment.gateway.ts,payment-order.service.ts,payment-order.service.spec.ts,payment-state.service.ts,payment-state.service.spec.ts,index.ts}`；`gateways/{wechat-pay.gateway.ts,wechat-pay.gateway.spec.ts,mock-pay.gateway.ts,mock-pay.gateway.spec.ts}`；`server/apps/wx-api/src/modules/payment/{payment.module.ts,payment.controller.ts,dto/req-payment.dto.ts}`；`server/test/integration/payment-concurrency.integration.spec.ts`。

- [ ] Schema 阶段确认金额均为整数分、唯一商户订单号、幂等键、用户归属、退款唯一关联、通知唯一事件及补偿索引。
- [ ] 定义以下渠道接口；支付业务通过接口调用，两个 Controller 都不直接调用微信 SDK。

```ts
export type PaymentProvider = 'wechat' | 'mock';
export type JsapiPaymentParams = {
  timeStamp: string;
  nonceStr: string;
  package: string;
  signType: 'RSA';
  paySign: string;
};
export type CreatePaymentRequest = {
  productCode: 'template-demo';
  // Idempotency-Key 由 Header 传入服务层；金额从服务端产品配置读取。
};
export type PaymentSummary = {
  id: string;
  amountCents: number;
  currency: 'CNY';
  status: 'CREATED' | 'PAYING' | 'PAID' | 'CLOSED';
  refundStatus: 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'CLOSED' | 'ABNORMAL' | null;
};
```

- [ ] Gateway 提供 createJsapiPayment、queryOrder、closeOrder、refund、queryRefund、verifyPaymentNotification、verifyRefundNotification；参数对象均使用服务端记录中的金额和身份。
- [ ] Red：篡改价格/产品、用户归属、并发幂等创建、同键不同请求、服务端金额快照、已付款重复拉起、预下单超时后查证。
- [ ] 使用真实数据库唯一约束验证并发创建，而不只 Mock Prisma。
- [ ] 实现示例商品、创建订单、预支付、本人列表详情与同步接口；网络调用不放在长数据库事务中。
- [ ] 微信依赖可参考 wechatpay-node-v3，但先检查选定版本和官方协议；用 adapter 屏蔽 SDK 差异，不复制租户参数或不可靠的字段假设。
- [ ] mock 网关提供可控制成功/取消/失败/待确认的演示行为，模拟订单号与真实订单隔离；POST /wx/payments/:id/mock-result 仅在开发/测试 mock 模式注册，校验本人且渠道为 mock，生产返回 404。

**出口：** 金额、身份、幂等性由后端控制；创建订单与付款确认是两个独立步骤。

## T09：支付/退款通知与主动查单

**新增：** `server/apps/wx-api/src/modules/payment/{payment-notify.controller.ts,payment-notify.controller.spec.ts}`；`server/apps/wx-api/src/common/filters/wechat-notify.filter.ts`；`server/libs/payment/src/{payment-notification.service.ts,payment-notification.service.spec.ts}`；`server/apps/wx-api/test/payment-notify.e2e-spec.ts`；`server/libs/payment/test/fixtures/`。

- [ ] Red：用专用测试 RSA 密钥和 AES-GCM 构造签名/加密 fixture，验证原始 body 被改一字节即失败；不只 mock 验签结果为 true。
- [ ] 覆盖错误签名、错误验证 key ID/证书序列号、过期时间、解密失败、金额/订单/商户/付款人不匹配、重复事件、相同事件不同摘要。
- [ ] 支付与退款 fixture 分别按实施时官方协议提供字段；退款不得假定与付款包含相同字段。
- [ ] main.ts 启用 rawBody；回调 Controller 使用明确的成功/失败 HTTP 响应，防止全局 Filter、Interceptor 和限流返回业务包装。
- [ ] 在同一数据库事务内插入已验证通知和执行条件状态更新；重复且已处理事件返回成功，处理失败允许微信重试。
- [ ] 支付查单与退款查单复用相同状态归并逻辑；异常/不确定结果保留原状态。
- [ ] e2e 验证 HTTP status/body、原始字节、已停用用户的合法交易通知仍能处理，以及数据库失败不错误回成功。

**出口：** 本地状态由可信服务端证据更新；通知重放与回调丢失都有处理路径。

## T10：全额退款与补偿任务

**新增：** `server/libs/payment/src/{payment-refund.service.ts,payment-refund.service.spec.ts,payment-reconcile.service.ts,payment-reconcile.service.spec.ts}`；`server/apps/wx-api/src/modules/payment/payment-reconcile.scheduler.ts`；补充 payment-concurrency.integration.spec.ts。

- [ ] Red：未付款拒绝、已退款拒绝新退款、两名管理员并发申请只创建一笔、金额固定原单、请求超时查证、成功状态不回退。
- [ ] 创建退款记录后调用微信；固定 outRefundNo，保留管理员 ID 和原因，拒绝请求篡改金额。
- [ ] 区分“微信受理退款”和“退款成功到账”，查询/回调确认后再更新 SUCCESS。
- [ ] 明确重试只复用原退款单号；已受理、关闭或异常状态按设计处理，不产生另一笔全额退款。
- [ ] 为恢复任务写数据库租约测试：双实例竞争、执行中进程退出、过期租约恢复、回调与任务并发更新。
- [ ] 实现 60 秒调度、每轮 50 条、1/2/5/15/30 分钟退避、最多 10 次、超限转人工同步；系统任务只留在 admin-api。
- [ ] 用户停用不阻止既有付款/退款补偿；定时任务使用服务器订单上下文，不伪造当前登录用户。

**出口：** 可安全发起一笔全额退款，进程重启与重复请求不会导致重复退款。

## T11：后台管理、权限与增量 seed

**新增：** `server/apps/admin-api/src/modules/wx/{wx.module.ts,user/,payment/}` 内 Controller/Service/DTO/测试；`web/src/views/wx/user/{user.vue,service.ts,user.test.ts}`；`web/src/views/wx/payment/{payment.vue,service.ts,payment.test.ts}`；`server/prisma/seed/initData/wx-template.ts`；`server/prisma/seed/wx-template.ts`。

- [ ] Red：用户/支付列表与详情权限、用户停用撤销会话、无退款权限、重复退款点击、退款失败保留记录。
- [ ] Controller 沿用现有 @Permission；前端 v-auth 使用设计第 9 节的同名权限标识。
- [ ] 用户分页支持昵称/用户编号/状态，详情显示安全资料、备注、注册及最近登录时间；启停状态复用 enableStatus。
- [ ] 支付页显示金额、交易与退款状态、真实/演示渠道、用户、时间、微信交易号；提供详情、同步和全额退款。
- [ ] 全额退款按钮显示原单金额并二次确认，提交中禁用；接口返回处理中时不能 toast“已退款成功”。
- [ ] seed 增加小程序菜单/按钮、支付与退款展示字典；应用协议状态是固定代码，字典只提供展示标签。
- [ ] 单独 `seed:wx-template` 幂等新增缺失配置，保留管理员已改标题和授权，不隐式授权所有角色，不重置现有密码或演示数据。
- [ ] 双进程测试：后台停用用户后 wx-api 下一个请求被拒绝，确保不依赖本地缓存同步。

```bash
pnpm --dir server test:admin --runInBand
pnpm --dir web test:run
pnpm --dir web type-check
pnpm --dir web build
```

**出口：** 权限菜单、按钮和接口成套可用，后台能管理小程序用户与交易。

## T12：小程序支付页面与两种运行模式

**新增：** `miniapp/src/services/payment.ts`、payment.test.ts；`miniapp/src/pages/payment/{index.vue,orders.vue,detail.vue,payment.logic.ts,payment.logic.test.ts}`；根 `dev:demo` 命令和文档。

- [ ] Red：金额从服务端读取、重复点击只提交一次、取消不宣称关闭、拉起失败可恢复、客户端 success 不直接设置 PAID。
- [ ] 实现示例商品页、支付记录分页与详情、退款进度；创建幂等键在同一次操作网络重试中保持稳定。
- [ ] 真实模式只使用服务端签名参数调用 uni.requestPayment；mock 模式由独立演示流程反馈，不伪造真实微信付款弹窗。
- [ ] 实现支付后 2 秒间隔、最多 10 次确认轮询；页面隐藏或卸载取消定时器；轮询超限显示待确认并允许刷新。
- [ ] 用户返回页面时恢复本地订单查询，避免因小程序被杀进程就丢失支付结果。
- [ ] 演示启动把 mock 配置传递给两个后端，小程序读取公开能力结果；真实生产构建不提供 mock 登录/支付操作入口。
- [ ] 通过开发者工具验证首次登录、头像昵称、付款成功/取消/失败、后台退款后小程序状态同步。

**出口：** 用户看得到支付和退款完整过程，所有处理中状态有明确反馈。

## T13：部署、文档、回归与交付

**修改：** `.github/workflows/deploy.yml`、README、CONTRIBUTING、AGENTS、docs/deployment.md、docs/module-development.md、OPTIMIZATION_ROADMAP 中对应条目。

**新增：** `.github/workflows/ci.yml`、`docs/miniapp-quickstart.md`、`docs/wechat-payment.md`、`docs/verification/wx-template-results.md`。

- [ ] CI 分别安装三个工程并按影响执行测试/构建；公共 libraries、Schema 或根工程配置变化触发两个后端检查。
- [ ] 核对从独立 server 锁文件安装生产依赖、Prisma Client 生成、应用 dist 路径、共享资源和私钥挂载；不能沿用原部署脚本复制 workspace 锁文件到单项目的做法。
- [ ] 发布流程迁移一次，两个后端分别重启；移除每次发布全量 seed，改为明确的增量初始化。
- [ ] 文档提供 PC 单独使用、本地演示、真实微信三条步骤；写明命令、示例配置、开发者工具导入路径和支付回调 URL。
- [ ] 文档写明 AppID/商户关联、HTTPS 合法域名、微信平台验证材料、用户资料能力、回调字段、查看故障和人工同步办法。
- [ ] 先运行最相关测试，再进行最终回归；lint 使用不自动修复的检查命令，验证后检查 diff。
- [ ] 未提供真实凭据时记录“真实微信未验证”，列出待执行的登录、真付、回调、全退和到账核对步骤，不把模拟测试当成真实验收。
- [ ] 提交给用户的是工作区改动、验证记录与必要配置步骤，不执行任何 Git 提交。

```bash
node --test scripts/dev.test.mjs
node scripts/check-boundaries.mjs
pnpm --dir server exec prisma validate
pnpm --dir server test --runInBand
pnpm --dir server test:integration --runInBand
pnpm --dir server test:e2e --runInBand
pnpm --dir server build:admin
pnpm --dir server build:wx
pnpm --dir server lint:check
pnpm --dir web test:run
pnpm --dir web type-check
pnpm --dir web lint:check
pnpm --dir web build
pnpm --dir miniapp test:run
pnpm --dir miniapp type-check
pnpm --dir miniapp lint:check
pnpm --dir miniapp build:mp-weixin
git diff --check
```

以上是目标脚本契约；对应阶段需要先在各 package.json 中实现。MySQL 集成与 HTTP e2e 使用独立测试环境。每条最终命令记录是否执行、退出码及失败原因；不能把因缺环境跳过的命令算作通过。

## 风险与检查点

| 检查点 | 实施要求 |
| --- | --- |
| 目录迁移面较大 | 先只迁移并回归，再增加用户与支付，保留分阶段差异记录 |
| 根依赖曾被隐式使用 | 干净安装验证三个工程，不从根 node_modules 借用依赖 |
| Nest 别名与 Jest | 各应用独立 @/，共享库仅 @app/*，构建和测试都验证 |
| 真实与演示混用 | provider、环境配置、登录入口、支付 adapter 均隔离，生产拒绝 mock |
| 微信回调字段差异 | 以当前官方支付/退款协议分别建 fixture；参考项目不作为协议权威 |
| 远程支付结果不确定 | 固定订单/退款单号，查询后决策，幂等事务与租约配合 |
| 开箱即用与外部凭据 | 演示路径可立即验证；真实路径需要使用者自己的平台配置 |
| 不提交期间的改动较大 | 每阶段保存验证结果，持续 git diff --check，不擅自暂存或提交 |

## 计划自检

- [x] 用户的四项工程要求均有任务：T02/T03/T04/T07；T07 已按用户要求改为提取 take-away 现有小程序模板及适用库。
- [x] 用户表、登录、我的、头像昵称、首页均覆盖：T05/T06/T07/T11。
- [x] 微信支付和后台全额退款均覆盖：T08/T09/T10/T11/T12。
- [x] PC 原功能兼容、身份隔离、支付异常与重复操作、演示和真实配置均有验收路径。
- [x] 文件位置、依赖方向、接口与状态名同完整设计一致；演示登录和演示支付端点已明确。
- [x] 没有提交、推送、合并、真实扣款或自动部署执行步骤。
- [x] T01–T13 的代码、测试、文档和部署配置已完成；未执行真实微信支付、设备联调及独立 MySQL 集成（缺少独立 TEST_DATABASE_URL），这些限制已记录在 `docs/verification/wx-template-results.md`。
