import { PaymentService } from './payment.service';

const config: any = {
  mode: 'mock',
  amountCents: 1,
  subject: '模板支付体验',
  appId: 'mock-app',
  mchId: 'mock',
};
const user: any = {
  id: 'u',
  provider: 'mock',
  appId: 'mock-app',
  openId: 'openid',
  status: '0',
  tokenVersion: 0,
};
const base: any = {
  id: 'o',
  wxUserId: 'u',
  provider: 'mock',
  appId: 'mock-app',
  mchId: 'mock',
  payerOpenId: 'openid',
  outTradeNo: 'trade',
  subject: '模板支付体验',
  amountCents: 1,
  currency: 'CNY',
  status: 'CREATED',
  expiresAt: new Date(Date.now() + 900000),
  requestHash: '',
  refund: null,
};
function setup(order: any = { ...base }) {
  const db: any = {
    wxUser: { findUnique: jest.fn().mockResolvedValue(user) },
    payOrder: {
      findUnique: jest.fn().mockResolvedValue(order),
      findFirst: jest.fn().mockResolvedValue(order),
      create: jest.fn(async ({ data }) => ({
        ...data,
        id: 'new',
        refund: null,
      })),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    payRefund: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(async ({ data }) => ({ ...data, id: 'r' })),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    payNotification: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({}),
    },
  };
  db.$transaction = jest.fn(async (fn) => fn(db));
  return { db, service: new PaymentService(db, config), order };
}
describe('payment ownership and server authority', () => {
  it('takes price and payer from server records, returns a safe summary', async () => {
    const { db, service } = setup();
    db.payOrder.findUnique.mockResolvedValue(null);
    const result = await service.create(user, 'template-demo', 'request-key');
    expect(result.amountCents).toBe(1);
    expect(result).not.toHaveProperty('payerOpenId');
    expect(db.payOrder.create.mock.calls[0][0].data).toMatchObject({
      amountCents: 1,
      payerOpenId: 'openid',
      provider: 'mock',
    });
  });
  it('rejects an unsupported product or missing idempotency key', async () => {
    const { service } = setup();
    await expect(
      service.create(user, 'arbitrary', 'request-key'),
    ).rejects.toThrow();
    await expect(service.create(user, 'template-demo', '')).rejects.toThrow();
  });
  it('returns not found for another user order', async () => {
    const { service, db } = setup();
    db.payOrder.findFirst.mockResolvedValue(null);
    await expect(service.owned('other', 'o')).rejects.toMatchObject({
      status: 404,
    });
  });
  it('rejects an idempotency key associated with a different request', async () => {
    const { service } = setup({ ...base, requestHash: 'different' });
    await expect(
      service.create(user, 'template-demo', 'request-key'),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('mock cancel keeps order pending, success cannot be undone by a later failure', async () => {
    const { service, db } = setup();
    await service.mockResult(user, 'o', 'cancel');
    expect(db.payOrder.updateMany).not.toHaveBeenCalled();
    db.payOrder.findFirst.mockResolvedValue({
      ...base,
      status: 'PAID',
      transactionId: 'mock_trade',
    });
    await service.mockResult(user, 'o', 'fail');
    expect(db.payOrder.updateMany).not.toHaveBeenCalled();
  });
  it('rejects mock mutation on real provider orders', async () => {
    const { service } = setup({ ...base, provider: 'wechat' });
    await expect(service.mockResult(user, 'o', 'success')).rejects.toThrow();
  });
  it('does not mark an expired mock order as paid', async () => {
    const { service, db } = setup({
      ...base,
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(
      service.mockResult(user, 'o', 'success'),
    ).rejects.toMatchObject({ status: 409 });
    expect(db.payOrder.updateMany).not.toHaveBeenCalled();
  });
  it('refuses refund before confirmed payment', async () => {
    const { service, db } = setup();
    await expect(
      service.refund('o', 'admin', '原因', 'refund-key'),
    ).rejects.toThrow();
    expect(db.payRefund.create).not.toHaveBeenCalled();
  });
  it('rejects changed contents for an existing processing refund idempotency key', async () => {
    const { service } = setup({
      ...base,
      status: 'PAID',
      refund: {
        status: 'PROCESSING',
        requestKey: 'refund-key',
        requestHash: 'original-request',
      },
    });
    await expect(
      service.refund('o', 'admin', 'changed', 'refund-key'),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('refund amount comes from the paid order and remains PROCESSING until query confirmation', async () => {
    const { service, db } = setup({
      ...base,
      status: 'PAID',
      transactionId: 'mock_trade',
    });
    await service.refund('o', 'admin', '原因', 'refund-key');
    expect(db.payRefund.create.mock.calls[0][0].data).toMatchObject({
      amountCents: 1,
      payOrderId: 'o',
      requestedById: 'admin',
    });
    expect(db.payRefund.updateMany.mock.calls[0][0].data.status).toBe(
      'PROCESSING',
    );
  });
});
