/* Test doubles intentionally implement only the Prisma surface used by this service. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { MemberService } from './member.service';

describe('member ownership and administrative revocation', () => {
  function setup() {
    const db = {
      wxUser: {
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        updateMany: jest.fn(),
      },
      wxSession: { updateMany: jest.fn() },
      wxFile: { findFirst: jest.fn() },
      $transaction: jest.fn(),
    };
    db.$transaction.mockImplementation((fn: any) =>
      typeof fn === 'function' ? fn(db) : Promise.all(fn),
    );
    return { db, service: new MemberService(db as any) };
  }
  it('disabling increments token version and revokes sessions in one transaction', async () => {
    const { db, service } = setup();
    db.wxUser.findUnique.mockResolvedValue({ id: 'u' });
    db.wxUser.update.mockResolvedValue({ id: 'u' });
    await service.updateAdmin('u', { status: '1', remark: 'reason' });
    expect(db.wxUser.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tokenVersion: { increment: 1 } }),
      }),
    );
    expect(db.wxSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { wxUserId: 'u', revokedAt: null } }),
    );
  });
  it('rejects another member avatar and missing member', async () => {
    const { db, service } = setup();
    db.wxUser.updateMany.mockResolvedValue({ count: 1 });
    db.wxFile.findFirst.mockResolvedValue(null);
    await expect(
      service.updateMe({ id: 'u', tokenVersion: 0 } as any, {
        avatarFileId: 'foreign',
      }),
    ).rejects.toThrow('头像文件不存在');
    db.wxUser.findUnique.mockResolvedValue(null);
    await expect(service.me('missing')).rejects.toThrow('用户不存在');
  });
  it('safe public profile excludes identity, remark and storage key', async () => {
    const { db, service } = setup();
    db.wxUser.findUnique.mockResolvedValue({
      id: 'u',
      nickName: 'Name',
      openId: 'private',
      remark: 'private',
      avatarFile: { id: 'f', url: 'https://avatar', key: 'private' },
    });
    const profile = await service.me('u');
    expect(profile).toEqual({
      id: 'u',
      nickName: 'Name',
      avatarFileId: 'f',
      avatarUrl: 'https://avatar',
    });
  });
});
