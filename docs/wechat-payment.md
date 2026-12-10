# 微信支付配置

支付配置只在服务端读取。小程序包只保留公开 AppID 和 API 地址，不得包含 AppSecret、商户证书、私钥或 API v3 密钥。

## 开发 mock

在 `server/.env` 中设置 `NODE_ENV=development`、`WX_PAY_MODE=mock`，并通过 `pnpm run dev:demo` 启动。mock 入口仅在 development/test 注册，生产环境会返回不可用；演示金额由 `PAY_DEMO_AMOUNT_CENTS` 控制。

## 真实支付

将支付变量放入运行 wx-api 或后台退款进程的服务端环境：

```dotenv
WX_PAY_MODE=wechat
WX_APP_ID=自己的小程序AppID
WX_PAY_MCH_ID=商户号
WX_PAY_CERT_SERIAL_NO=商户证书序列号
WX_PAY_PRIVATE_KEY_PATH=/secure/path/apiclient_key.pem
WX_PAY_API_V3_KEY=32字节密钥
WX_PAY_VERIFY_MODE=public-key
WX_PAY_PUBLIC_KEY_PATH=/secure/path/wechatpay_public_key.pem
WX_PAY_PUBLIC_KEY_ID=微信支付公钥ID
WX_PAY_NOTIFY_URL=https://api.example.com/wx/payments/notify
WX_REFUND_NOTIFY_URL=https://api.example.com/wx/payments/refunds/notify
```

通知地址必须是 HTTPS，并能把原始请求字节转发到服务端。服务端会校验时间窗、签名、公钥/证书序列号、AES-GCM 报文、订单金额、商户号和付款人，再在事务中更新状态。重复通知可安全重试。

后台全额退款使用 `POST /wx-payment/:id/refund`，请求头必须有新的 `Idempotency-Key`，金额始终取已支付订单快照，接口返回 `PROCESSING` 时仍需等待微信通知或主动同步。退款不会在部署流程中自动发起。

真实验收需要自己的 AppID、商户号、支付证书、HTTPS 回调和独立测试订单；当前工作区未执行真实扣款、退款或开发者工具设备联调。
