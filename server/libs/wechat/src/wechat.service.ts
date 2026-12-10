import { ApiException } from '@app/common';
import type { WxConfig } from '@app/config/wx.config';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type WechatIdentity = {
  provider: 'wechat' | 'mock';
  appId: string;
  openId: string;
  unionId?: string;
};

@Injectable()
export class WechatService {
  constructor(private readonly config: ConfigService) {}

  async exchangeCode(code: string): Promise<WechatIdentity> {
    const cfg = this.config.get<WxConfig>('wx')!;
    if (cfg.authMode !== 'wechat')
      throw new ApiException('当前未启用微信登录', 400);
    const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.search = new URLSearchParams({
      appid: cfg.appId,
      secret: cfg.appSecret,
      js_code: code,
      grant_type: 'authorization_code',
    }).toString();
    let data: Record<string, unknown>;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error('upstream unavailable');
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      throw new ApiException('微信登录暂不可用，请稍后重试', 502);
    }
    if (
      data.errcode ||
      typeof data.openid !== 'string' ||
      !data.openid ||
      data.openid.length > 128
    )
      throw new ApiException('微信登录失败，请重新登录', 400);
    return {
      provider: 'wechat',
      appId: cfg.appId,
      openId: data.openid,
      ...(typeof data.unionid === 'string' && data.unionid.length <= 128
        ? { unionId: data.unionid }
        : {}),
    };
  }
}
