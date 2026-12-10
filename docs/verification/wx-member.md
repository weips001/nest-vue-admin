# 小程序身份与头像验证

`server` 目录分别执行：

```powershell
pnpm exec jest --config jest.config.cjs --selectProjects shared --runInBand --testPathPatterns wx.config wechat.service member.service
pnpm exec jest --config jest.config.cjs --selectProjects wx-api --runInBand
pnpm exec tsc --project apps/wx-api/tsconfig.app.json --noEmit --incremental false
pnpm build:wx
```

单测通过 Mock Prisma 验证权限，不连接或修改开发数据库。真实数据库并发测试需提供独立 `TEST_DATABASE_URL`，不能将开发 `DATABASE_URL` 当作测试库。

已覆盖：独立 JWT 密钥、issuer/audience/type 校验、每次请求的会话撤销及用户状态/版本校验、SHA256 刷新摘要、CAS 轮换与重放拒绝、停用时原子递增版本并撤销会话、头像归属、图片解码和重新编码、超限/伪造图片、数据库失败后清理存储。HTTP 测试验证默认鉴权、匿名首页、资料白名单、昵称 trim 以及管理端路由隔离。

开发联调：复制 `server/.env.example` 为 `server/.env`，设置独立 `WX_JWT_SECRET` 和数据库连接。示例默认真实微信登录，需填写服务端 AppID/Secret。`pnpm dev:wx` 默认监听3334，接口前缀 `/wx`。访客可访问 `GET /wx/home` 和 `GET /wx/health`。仅显式 `NODE_ENV=development|test` 与 `WX_AUTH_MODE=mock` 同时成立时注册 `POST /wx/auth/mock-login`，它只使用固定开发身份，忽略客户端身份字段。真实模式通过 `POST /wx/auth/login` 传入 `wx.login` 的 code，AppID/Secret 只从服务端读取。

会话接口：`POST /wx/auth/refresh` 传 `{refreshToken}`；`POST /wx/auth/logout` 需要当前 access token，撤销其会话。资料接口为 `GET/PUT /wx/users/me`；只接受 `nickName` 和本人已上传的 `avatarFileId`。头像通过 `POST /wx/files/avatar` 的 `file` 表单字段上传，限制2MB，只接受可解码的静态 JPEG/PNG/WebP，重新编码为 WebP；响应仅提供文件 id/url，不提供存储 key。

上线前必须切换真实登录模式、填写 `WX_APP_ID/WX_APP_SECRET`、生成独立签名密钥，并在微信平台配置 HTTPS 请求/上传合法域名。生产环境禁止 mock 登录与 mock 支付。验证码、session_key、openid、应用密钥、令牌及请求体不进入 wx-api 日志。
