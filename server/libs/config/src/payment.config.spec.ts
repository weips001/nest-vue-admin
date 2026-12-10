import { getPaymentConfig } from './payment.config';
describe('payment capabilities configuration', () => {
  it('disabled mode does not need merchant credentials', () => {
    expect(getPaymentConfig({}).mode).toBe('disabled');
  });
  it('production rejects mock', () => {
    expect(() =>
      getPaymentConfig({ NODE_ENV: 'production', WX_PAY_MODE: 'mock' }),
    ).toThrow();
  });
  it('mock requires an explicit development or test environment', () => {
    expect(() => getPaymentConfig({ WX_PAY_MODE: 'mock' })).toThrow();
  });
  it('real mode rejects incomplete merchant configuration', () => {
    expect(() => getPaymentConfig({ WX_PAY_MODE: 'wechat' })).toThrow();
  });
  it('amount is a positive bounded integer', () => {
    for (const amount of ['0', '-1', '1.5', 'NaN', '2147483648'])
      expect(() =>
        getPaymentConfig({ PAY_DEMO_AMOUNT_CENTS: amount }),
      ).toThrow();
  });
});
