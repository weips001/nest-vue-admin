# 微信小程序模板

从既有 uni-app / unibest 模板白名单提取，保留原作者 MIT LICENSE、Wot UI 2.3.2、UnoCSS、z-paging 2.8.7、Pinia 和 dayjs。这里是独立 pnpm 工程，锁文件与管理端分离。

```powershell
cd miniapp
pnpm install --frozen-lockfile
Copy-Item env/.env.example env/.env.local
pnpm dev:mp-weixin
```

在微信开发者工具中打开 `dist/dev/mp-weixin`，配置自己的公开 AppID。后端默认 `http://127.0.0.1:3334`，所有 API 在 `/wx` 下。设备联调须使用设备可达的 HTTPS 域名并配置微信合法域名；头像上传还需要 uploadFile 合法域名。AppSecret、商户证书、私钥只能配置在服务端。

Mock 必须同时满足开发构建、`VITE_ENABLE_MOCK=true`、服务端对应能力为 `mock`。生产构建即使设置该变量，也不会提供 mock 入口。支付成功以服务端核实的订单状态为准；微信客户端回调只触发同步，不作为付款证明。

```powershell
pnpm test:run
pnpm type-check
pnpm build:mp-weixin
```

路由来自 `pages.config.ts` 和 `src/pages`。不包含原业务页面或用于恢复原页面的生成脚本，也不包含自动发布脚本和上传密钥。新增页面时同时维护 `src/services/navigation.ts` 中允许的登录回跳目标。
