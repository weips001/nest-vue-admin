# 小程序快速开始

小程序是独立的 `miniapp` 工程，服务端仍在 `server` 的 Nest workspace 中。首次安装分别执行：

```powershell
pnpm --dir server install
pnpm --dir miniapp install
Copy-Item server/.env.example server/.env
Copy-Item miniapp/env/.env.example miniapp/env/.env.local
```

开发演示使用显式 mock（配置仍统一写在 `server/.env`，该命令会覆盖 mock 相关变量）：

```powershell
pnpm run dev:demo
```

只开发 API 和小程序：

```powershell
pnpm run dev:wx
```

在微信开发者工具中导入 `miniapp/dist/dev/mp-weixin`。真实联调时，在 `server/.env` 中把 `WX_AUTH_MODE` 改为 `wechat`，填写 AppID/AppSecret，并使用设备可访问的 HTTPS 域名；AppSecret 只放服务端。支付真实配置见 [wechat-payment.md](wechat-payment.md)。

模板包含首页、微信登录、头像昵称、我的、支付体验、订单列表和订单详情。支付状态以服务端查单或通知为准，客户端支付回调不会直接把订单改成已支付。
