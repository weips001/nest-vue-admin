import { WechatService } from './wechat.service';

describe('WeChat code exchange', () => {
  const cfg = {
    appId: 'server-app',
    appSecret: 'server-secret',
    authMode: 'wechat',
  };
  afterEach(() => jest.restoreAllMocks());
  it('uses fixed server app and returns only identity', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          openid: 'openid',
          session_key: 'private',
          unionid: 'union',
        }),
    } as Response);
    const value = await new WechatService({
      get: () => cfg,
    } as any).exchangeCode('code');
    expect(value).toEqual({
      provider: 'wechat',
      appId: 'server-app',
      openId: 'openid',
      unionId: 'union',
    });
    expect((fetcher.mock.calls[0][0] as URL).searchParams.get('appid')).toBe(
      'server-app',
    );
  });
  it('sanitizes upstream failures', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('server-secret code openid'));
    await expect(
      new WechatService({ get: () => cfg } as any).exchangeCode('code'),
    ).rejects.toThrow('微信登录暂不可用');
  });
  it('rejects expired codes without leaking upstream fields', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ errcode: 40029, errmsg: 'secret' }),
    } as Response);
    await expect(
      new WechatService({ get: () => cfg } as any).exchangeCode('code'),
    ).rejects.toThrow('微信登录失败');
  });
});
