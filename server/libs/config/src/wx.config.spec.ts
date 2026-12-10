import { getWxConfig } from './wx.config';

describe('wx configuration isolation', () => {
  const real = {
    WX_APP_ID: 'app',
    WX_APP_SECRET: 'secret',
    WX_JWT_SECRET: 'x'.repeat(40),
  };
  it('requires its own signing secret and real app credentials', () => {
    expect(() => getWxConfig({ JWT_SECRET: 'admin' })).toThrow();
    expect(getWxConfig(real).authMode).toBe('wechat');
  });
  it('only enables explicit mock in development or test', () => {
    expect(() =>
      getWxConfig({ ...real, WX_AUTH_MODE: 'mock', NODE_ENV: 'production' }),
    ).toThrow();
    expect(() => getWxConfig({ ...real, WX_AUTH_MODE: 'mock' })).toThrow();
    expect(
      getWxConfig({
        WX_AUTH_MODE: 'mock',
        NODE_ENV: 'test',
        WX_JWT_SECRET: real.WX_JWT_SECRET,
      }).authMode,
    ).toBe('mock');
  });
  it('rejects shared admin secret and invalid TTL', () => {
    expect(() =>
      getWxConfig({ ...real, JWT_SECRET: real.WX_JWT_SECRET }),
    ).toThrow();
    expect(() =>
      getWxConfig({ ...real, WX_ACCESS_EXPIRES_IN: '-1' }),
    ).toThrow();
  });
});
