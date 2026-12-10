import { ApiException } from '@app/common';
import type { WxConfig } from '@app/config/wx.config';
import { PrismaService } from '@app/database';
import type { CurrentWxUserType } from '@app/member';
import { MemberService } from '@app/member';
import type { WechatIdentity } from '@app/wechat';
import { WechatService } from '@app/wechat';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomUUID } from 'node:crypto';

type WxClaims = {
  sub: string;
  sid: string;
  tokenVersion: number;
  type: 'access' | 'refresh';
};
const ISSUER = 'nva-wx';
const AUDIENCE = 'nva-miniapp';

@Injectable()
export class WxAuthService {
  private readonly cfg: WxConfig;
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    config: ConfigService,
    private readonly members: MemberService,
    private readonly wechat: WechatService,
  ) {
    this.cfg = config.get<WxConfig>('wx')!;
  }

  async login(code: string) {
    return this.createSession(await this.wechat.exchangeCode(code));
  }

  async mockLogin() {
    if (this.cfg.authMode !== 'mock') throw new ApiException('接口不存在', 404);
    return this.createSession({
      provider: 'mock',
      appId: this.cfg.appId,
      openId: 'fixed-development-member',
    });
  }

  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
  private tokens(userId: string, sessionId: string, tokenVersion: number) {
    const payload = { sub: userId, sid: sessionId, tokenVersion };
    const options = {
      secret: this.cfg.jwtSecret,
      algorithm: 'HS256' as const,
      issuer: ISSUER,
      audience: AUDIENCE,
    };
    return {
      accessToken: this.jwt.sign(
        { ...payload, type: 'access' },
        { ...options, expiresIn: this.cfg.accessTtl, jwtid: randomUUID() },
      ),
      refreshToken: this.jwt.sign(
        { ...payload, type: 'refresh' },
        { ...options, expiresIn: this.cfg.refreshTtl, jwtid: randomUUID() },
      ),
    };
  }
  private verify(token: string, type: WxClaims['type']): WxClaims {
    try {
      const claims = this.jwt.verify<WxClaims>(token, {
        secret: this.cfg.jwtSecret,
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      if (
        claims.type !== type ||
        typeof claims.sub !== 'string' ||
        !claims.sub ||
        typeof claims.sid !== 'string' ||
        !claims.sid ||
        !Number.isSafeInteger(claims.tokenVersion) ||
        claims.tokenVersion < 0
      )
        throw new Error('invalid claims');
      return claims;
    } catch {
      throw new ApiException('登录已失效，请重新登录', 401);
    }
  }

  private async createSession(identity: WechatIdentity) {
    const work = () =>
      this.prisma.$transaction(async (tx) => {
        // Upsert only identity data, never status/version: row lock serializes administrator disable.
        const user = await tx.wxUser.upsert({
          where: {
            provider_appId_openId: {
              provider: identity.provider,
              appId: identity.appId,
              openId: identity.openId,
            },
          },
          create: identity,
          update: {
            lastLoginAt: new Date(),
            ...(identity.unionId ? { unionId: identity.unionId } : {}),
          },
        });
        if (user.status !== '0') throw new ApiException('用户已停用', 403);
        const id = randomUUID();
        const tokens = this.tokens(user.id, id, user.tokenVersion);
        await tx.wxSession.create({
          data: {
            id,
            wxUserId: user.id,
            refreshTokenHash: this.hash(tokens.refreshToken),
            expiresAt: new Date(Date.now() + this.cfg.refreshTtl * 1000),
          },
        });
        return { ...tokens, userId: user.id };
      });
    let result:
      | { accessToken: string; refreshToken: string; userId: string }
      | undefined;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        result = await work();
        break;
      } catch (error) {
        if (
          !(error instanceof Object) ||
          !('code' in error) ||
          error.code !== 'P2002' ||
          attempt === 2
        )
          throw error;
      }
    }
    if (!result) throw new ApiException('登录暂不可用，请稍后重试', 503);
    return {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      user: await this.members.me(result.userId),
    };
  }

  async authenticate(token: string): Promise<CurrentWxUserType> {
    const claims = this.verify(token, 'access');
    const session = await this.prisma.wxSession.findUnique({
      where: { id: claims.sid },
      include: { user: true },
    });
    if (
      !session ||
      session.wxUserId !== claims.sub ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      session.user.status !== '0' ||
      session.user.tokenVersion !== claims.tokenVersion
    )
      throw new ApiException('登录已失效，请重新登录', 401);
    return {
      id: claims.sub,
      sessionId: claims.sid,
      provider: session.user.provider,
      appId: session.user.appId,
      tokenVersion: claims.tokenVersion,
    };
  }

  async refresh(refreshToken: string) {
    const claims = this.verify(refreshToken, 'refresh');
    const tokens = this.tokens(claims.sub, claims.sid, claims.tokenVersion);
    await this.prisma.$transaction(async (tx) => {
      // Acquire user lock before session CAS, same order as administrative disable.
      const active = await tx.wxUser.updateMany({
        where: {
          id: claims.sub,
          status: '0',
          tokenVersion: claims.tokenVersion,
        },
        data: { updatedAt: new Date() },
      });
      if (!active.count) throw new ApiException('登录已失效，请重新登录', 401);
      const changed = await tx.wxSession.updateMany({
        where: {
          id: claims.sid,
          wxUserId: claims.sub,
          refreshTokenHash: this.hash(refreshToken),
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { status: '0', tokenVersion: claims.tokenVersion },
        },
        data: {
          refreshTokenHash: this.hash(tokens.refreshToken),
          expiresAt: new Date(Date.now() + this.cfg.refreshTtl * 1000),
        },
      });
      if (changed.count !== 1)
        throw new ApiException('登录已失效，请重新登录', 401);
    });
    return { ...tokens, user: await this.members.me(claims.sub) };
  }

  async logout(current: CurrentWxUserType) {
    await this.prisma.wxSession.updateMany({
      where: { id: current.sessionId, wxUserId: current.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return null;
  }
}
