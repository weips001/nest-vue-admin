/* Test doubles intentionally implement only the Prisma surface used by this service. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return */
import { JwtService } from '@nestjs/jwt';
import { WxAuthService } from './auth.service';

describe('wx sessions', () => {
  const cfg = {
    jwtSecret: 'wx-only-secret'.repeat(3),
    accessTtl: 900,
    refreshTtl: 86400,
    authMode: 'mock',
    appId: 'mock-app',
  };
  function setup() {
    const user = {
      id: 'u',
      status: '0',
      tokenVersion: 0,
      provider: 'mock',
      appId: 'mock-app',
    };
    const db = {
      wxUser: {
        upsert: jest.fn().mockResolvedValue(user),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      wxSession: {
        create: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(),
    };
    db.$transaction.mockImplementation((fn: any) => fn(db));
    const jwt = new JwtService();
    const auth = new WxAuthService(
      db as any,
      jwt,
      { get: () => cfg } as any,
      { me: jest.fn().mockResolvedValue({ id: 'u' }) } as any,
      {} as any,
    );
    return { auth, db, jwt, user };
  }
  it('issues scoped tokens, stores only refresh hash and never resets a disabled user', async () => {
    const { auth, db, jwt, user } = setup();
    const tokens = await auth.mockLogin();
    const claims = jwt.verify(tokens.accessToken, {
      secret: cfg.jwtSecret,
      issuer: 'nva-wx',
      audience: 'nva-miniapp',
    });
    expect(claims.type).toBe('access');
    expect(claims.sub).toBe('u');
    const session = db.wxSession.create.mock.calls[0][0].data;
    expect(session.refreshTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(session.refreshTokenHash).not.toBe(tokens.refreshToken);
    user.status = '1';
    await expect(auth.mockLogin()).rejects.toThrow('用户已停用');
  });
  it('rejects administrator tokens and invalid session state on every request', async () => {
    const { auth, db, jwt, user } = setup();
    await expect(
      auth.authenticate(jwt.sign({ sub: 'admin' }, { secret: 'admin-secret' })),
    ).rejects.toThrow();
    const tokens = await auth.mockLogin();
    db.wxSession.findUnique.mockResolvedValue(null);
    await expect(auth.authenticate(tokens.accessToken)).rejects.toThrow();
    db.wxSession.findUnique.mockResolvedValue({
      id: 's',
      wxUserId: 'u',
      user,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10000),
    });
    expect((await auth.authenticate(tokens.accessToken)).id).toBe('u');
    user.status = '1';
    await expect(auth.authenticate(tokens.accessToken)).rejects.toThrow();
    user.status = '0';
    user.tokenVersion = 1;
    await expect(auth.authenticate(tokens.accessToken)).rejects.toThrow();
    user.tokenVersion = 0;
    db.wxSession.findUnique.mockResolvedValue({
      wxUserId: 'u',
      user,
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 10000),
    });
    await expect(auth.authenticate(tokens.accessToken)).rejects.toThrow();
    db.wxSession.findUnique.mockResolvedValue({
      wxUserId: 'u',
      user,
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(auth.authenticate(tokens.accessToken)).rejects.toThrow();
  });
  it('rotates refresh with CAS; replay and refresh-as-access fail', async () => {
    const { auth, db } = setup();
    const tokens = await auth.mockLogin();
    await expect(auth.authenticate(tokens.refreshToken)).rejects.toThrow();
    const rotated = await auth.refresh(tokens.refreshToken);
    expect(rotated.refreshToken).not.toBe(tokens.refreshToken);
    expect(db.wxSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          refreshTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
          user: { status: '0', tokenVersion: 0 },
        }),
      }),
    );
    db.wxSession.updateMany.mockResolvedValue({ count: 0 });
    await expect(auth.refresh(tokens.refreshToken)).rejects.toThrow();
  });
  it('does not rotate refresh after concurrent disable, and logout revokes session', async () => {
    const { auth, db } = setup();
    const tokens = await auth.mockLogin();
    db.wxUser.updateMany.mockResolvedValue({ count: 0 });
    await expect(auth.refresh(tokens.refreshToken)).rejects.toThrow();
    await auth.logout({ id: 'u', sessionId: 's' } as any);
    expect(db.wxSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 's', wxUserId: 'u', revokedAt: null },
      }),
    );
  });
  it('retries concurrent first-login identity conflicts with a bounded transaction retry', async () => {
    const { auth, db } = setup();
    db.$transaction.mockRejectedValueOnce(
      Object.assign(new Error('identity conflict'), { code: 'P2002' }),
    );
    expect((await auth.mockLogin()).user.id).toBe('u');
    expect(db.$transaction).toHaveBeenCalledTimes(2);
    db.$transaction.mockRejectedValue(
      Object.assign(new Error('identity conflict'), { code: 'P2002' }),
    );
    await expect(auth.mockLogin()).rejects.toThrow('identity conflict');
    expect(db.$transaction).toHaveBeenCalledTimes(5);
  });
});
