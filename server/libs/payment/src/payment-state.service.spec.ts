import { PaymentStateService } from './payment-state.service';
const order: any = {
  id: 'o',
  outTradeNo: 'trade',
  appId: 'app',
  mchId: 'merchant',
  payerOpenId: 'payer',
  amountCents: 1,
  currency: 'CNY',
  transactionId: null,
  status: 'CREATED',
};
const payment: any = {
  out_trade_no: 'trade',
  appid: 'app',
  mchid: 'merchant',
  payer: { openid: 'payer' },
  amount: { total: 1, currency: 'CNY' },
  transaction_id: 'transaction',
  trade_state: 'SUCCESS',
  success_time: new Date().toISOString(),
};
describe('trusted payment state merging', () => {
  const state = new PaymentStateService();
  it('repairs CLOSED with fully checked paid evidence', async () => {
    const tx: any = {
      payOrder: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    await state.payment(tx, { ...order, status: 'CLOSED' }, payment);
    expect(tx.payOrder.updateMany.mock.calls[0][0].data.status).toBe('PAID');
  });
  it.each([
    'appid',
    'mchid',
    'out_trade_no',
    'payer',
    'amount',
    'transaction_id',
  ])('rejects mismatched %s without state writes', async (key) => {
    const tx: any = { payOrder: { updateMany: jest.fn() } };
    await expect(
      state.payment(tx, order, {
        ...payment,
        [key]: key === 'transaction_id' ? '' : 'wrong',
      }),
    ).rejects.toThrow();
    expect(tx.payOrder.updateMany).not.toHaveBeenCalled();
  });
  it('does not roll back PAID on late CLOSED', async () => {
    const tx: any = { payOrder: { updateMany: jest.fn() } };
    await state.payment(
      tx,
      { ...order, status: 'PAID', transactionId: 'transaction' },
      { ...payment, trade_state: 'CLOSED' },
    );
    expect(tx.payOrder.updateMany).not.toHaveBeenCalled();
  });
  it('accepts authenticated REFUND as an existing paid transaction fact', async () => {
    const tx: any = { payOrder: { updateMany: jest.fn() } };
    await state.payment(tx, order, { ...payment, trade_state: 'REFUND' });
    expect(tx.payOrder.updateMany.mock.calls[0][0].data.status).toBe('PAID');
  });
  it('validates refund totals/association without requiring payer or appid', async () => {
    const tx: any = { payRefund: { updateMany: jest.fn() } };
    const refund: any = {
      id: 'r',
      outRefundNo: 'refund',
      amountCents: 1,
      status: 'PROCESSING',
      refundId: null,
    };
    const evidence: any = {
      mchid: 'merchant',
      out_trade_no: 'trade',
      out_refund_no: 'refund',
      transaction_id: 'transaction',
      refund_id: 'remote-refund',
      refund_status: 'SUCCESS',
      amount: { total: 1, refund: 1, currency: 'CNY' },
      success_time: new Date().toISOString(),
    };
    await state.refund(
      tx,
      { ...order, transactionId: 'transaction' },
      refund,
      evidence,
    );
    expect(tx.payRefund.updateMany.mock.calls[0][0].data.status).toBe(
      'SUCCESS',
    );
    await expect(
      state.refund(tx, order, refund, {
        ...evidence,
        amount: { total: 1, refund: 2, currency: 'CNY' },
      }),
    ).rejects.toThrow();
  });
});
