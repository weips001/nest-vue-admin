# 小程序后台管理验证

## 范围

- `wx-user` 会员列表、详情、启停和备注接口，权限分别为 `wx:user:list`、`wx:user:detail`、`wx:user:status`、`wx:user:update`。
- `wx-payment` 支付列表、详情、状态核对和全额退款接口，权限分别为 `wx:payment:list`、`wx:payment:detail`、`wx:payment:sync`、`wx:payment:refund`。
- 管理端退款请求只提交原因，金额始终取原订单金额；`Idempotency-Key` 在网络重试时保持不变。处理中状态会显示为处理中，待核对状态不会被标记为成功。
- `prisma/seed/initData/wx-template.ts` 为增量种子，只创建缺失菜单、按钮和字典项。不会重写已有菜单标题、字典标签或角色分配；默认种子入口会调用它。

## 验证命令

```text
server: pnpm exec jest --config apps/admin-api/jest.config.cjs --runInBand wx.controller.spec.ts wx-seed.spec.ts
server: pnpm run build:admin
web: pnpm run type-check
web: pnpm test:run
web: pnpm run build-only
```

上述命令在本次修改中通过。未执行生产数据库种子；应在独立测试数据库验证迁移和初始化。
