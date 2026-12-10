import { createHash } from 'node:crypto';
import { WechatPayGateway } from './gateways/wechat-pay.gateway';
import { PaymentService } from './payment.service';
const order: any = {
  id: 'o',
  provider: 'wechat',
  appId: 'app',
  mchId: 'merchant',
  payerOpenId: 'payer',
  outTradeNo: 'trade',
  amountCents: 1,
  currency: 'CNY',
  status: 'CREATED',
  transactionId: null,
  refund: null,
};
const event = {
  id: 'event',
  eventType: 'TRANSACTION.SUCCESS',
  resource: {
    appid: 'app',
    mchid: 'merchant',
    payer: { openid: 'payer' },
    out_trade_no: 'trade',
    transaction_id: 'transaction',
    trade_state: 'SUCCESS',
    success_time: new Date().toISOString(),
    amount: { total: 1, currency: 'CNY' },
  },
};
const body = Buffer.from('signed original body');
function setup() {
  let active = false;
  const calls: string[] = [];
  const db: any = {
    payOrder: {
      findUnique: jest.fn().mockResolvedValue(order),
      updateMany: jest.fn(async () => {
        expect(active).toBe(true);
        calls.push('state');
        return { count: 1 };
      }),
    },
    payNotification: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(async () => {
        expect(active).toBe(true);
        calls.push('notification');
        return {};
      }),
    },
  };
  db.$transaction = jest.fn(async (fn) => {
    active = true;
    try {
      return await fn(db);
    } finally {
      active = false;
    }
  });
  const service = new PaymentService(db, {
    mode: 'wechat',
    appId: 'app',
    mchId: 'merchant',
  } as any);
  jest.spyOn(WechatPayGateway.prototype, 'notification').mockReturnValue(event);
  return { db, service, calls };
}
afterEach(() => jest.restoreAllMocks());
it('commits notification and state within one transaction without consulting user status', async () => {
  const { service, calls } = setup();
  await service.notify({}, body, 'payment');
  expect(calls).toEqual(['state', 'notification']);
});
it('accepts a processed replay only when original bytes match', async () => {
  const { service, db } = setup();
  db.payNotification.findUnique.mockResolvedValue({
    payloadHash: createHash('sha256').update(body).digest('hex'),
  });
  await service.notify({}, body, 'payment');
  expect(db.$transaction).not.toHaveBeenCalled();
  await expect(
    service.notify({}, Buffer.from('changed body'), 'payment'),
  ).rejects.toMatchObject({ status: 409 });
});
it('propagates persistence failure so WeChat retries instead of acknowledging it', async () => {
  const { service, db } = setup();
  db.payNotification.create.mockRejectedValue(new Error('database failure'));
  await expect(service.notify({}, body, 'payment')).rejects.toThrow(
    'database failure',
  );
});
it('rejects mismatched paid evidence without inserting a notification', async () => {
  const { service, db } = setup();
  jest
    .mocked(WechatPayGateway.prototype.notification)
    .mockReturnValue({
      ...event,
      resource: { ...event.resource, amount: { total: 999, currency: 'CNY' } },
    });
  await expect(service.notify({}, body, 'payment')).rejects.toThrow();
  expect(db.payNotification.create).not.toHaveBeenCalled();
});
