# 微信小程序模板实施结果

## 已完成

- 根目录已平铺为独立的 `server`、`web`、`miniapp` 工程；根目录不再维护 pnpm workspace。
- `server` 内保留 Nest workspace，包含 `admin-api`、`wx-api` 和 config/database/common/cache/storage/utils/member/wechat/payment 共享库。
- 新增小程序用户、会话、头像文件、支付订单、退款和通知模型及 Prisma migration；管理员数据表保持原模型。
- 小程序包含首页、登录、我的、头像昵称、支付体验、订单列表和详情页面；支付 mock 与真实模式显式隔离。
- 后台新增小程序用户和支付管理、同步、全额退款接口及权限菜单；seed 增量脚本不会重置管理员密码、标题或角色授权。
- CI 和部署按三个独立工程安装，服务端分别构建两个 Nest 应用，部署时只执行 migration，不执行全量 seed。
- 服务端配置已统一为 `server/.env`；管理端和 wx-api 共用同一份环境文件，删除了独立的 `.env.wx.example`。

## 已验证

- `server` admin-api：28 suites / 224 tests 通过；wx-api：4 suites / 13 tests 通过。
- shared：12 suites / 57 tests 通过；支付与配置针对性测试 6 suites / 38 tests 通过；过期 mock 订单回归测试已覆盖。
- Web：8 files / 38 tests、类型检查和构建通过；miniapp：6 files / 21 tests、类型检查和微信构建通过。
- `scripts/dev.test.mjs`、边界检查、Prisma schema validate 已验证。

严格 ESLint 检查暂未通过：server 迁移后的既有管理员代码和新测试中的 mock `any` 触发了项目原有的类型安全/Prettier 规则，Web 也保留了原有组件命名和显式 `any` 规则告警。类型检查、构建和测试均未依赖关闭 ESLint 或排除测试文件；这部分应作为独立代码质量债务继续处理。

## 尚未执行

- `TEST_DATABASE_URL` 未提供，独立 MySQL integration runner 因安全设计报告 NOT RUN；不会复用 `DATABASE_URL`。
- 未使用真实微信 AppID/AppSecret、商户证书或测试订单，因此真实登录、支付、回调、全额退款和到账核对尚未验收。
- 未在微信开发者工具和真实设备上执行页面联调。

## 2026-11-28 拆分后复核修复

- 删除小程序缺失的本地补丁配置，将 `@uni-helper/uni-types` 从 `1.0.0-alpha.6` 更新为 `1.5.0`，仅更新匹配的类型依赖，运行时直接依赖版本保持不变。独立 frozen-lockfile 安装、21 个测试、微信构建和构建后类型检查通过。
- Prisma CLI 移至生产依赖，与 Client 固定为 `6.19.2`；部署流程在安装生产依赖后显式生成 Client，再执行 migration，成功后重启。隔离目录的生产安装、CLI 调用、Client 生成和实例化通过；未连接生产环境或执行真实 migration。
- 根 `dev` 默认启动管理端，新增 `dev:all`，保留 `dev:wx`、`dev:demo`；启动脚本先复现默认误启动小程序的失败测试，修改后 8 个测试通过。
- 本次 `pnpm run test` 全部通过：根脚本 8、server 294、web 38、miniapp 21 个用例；双后端构建通过。原有 Lint 债务未在本次处理。

- 线上 PM2 列表确认管理端名称为 `nva`。新增仅包含该应用的 ecosystem 配置，部署在发现旧入口时重建该进程，再使用新入口启动；微信端仍仅重启已有进程。使用隔离 `PM2_HOME` 的真实 PM2 6 验证首次入口切换和重复部署通过，旁路模拟应用 PID 保持不变、未创建微信进程。未连接线上服务器；首次发布成功后需执行 `pm2 save` 保存新入口。
