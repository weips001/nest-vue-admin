/* Test doubles intentionally implement only the storage/Prisma methods under test. */
/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return */
import sharp from 'sharp';
import { FilesService } from './files.service';

describe('member avatar boundary', () => {
  function setup() {
    const storage = {
      upload: jest
        .fn()
        .mockResolvedValue({ key: 'private/key', url: 'https://avatar' }),
      delete: jest.fn(),
    };
    const db = {
      wxUser: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      wxFile: {
        create: jest.fn().mockResolvedValue({ id: 'f', url: 'https://avatar' }),
      },
      $transaction: jest.fn(),
    };
    db.$transaction.mockImplementation((fn: any) => fn(db));
    return {
      storage,
      db,
      service: new FilesService(
        db as any,
        { createStorage: () => storage } as any,
      ),
    };
  }
  it('rejects spoofed images, unsupported formats and oversize files before storage', async () => {
    const { service, storage } = setup();
    await expect(
      service.avatar(
        { id: 'u' } as any,
        {
          buffer: Buffer.from('not image'),
          size: 9,
          mimetype: 'image/png',
        } as any,
      ),
    ).rejects.toThrow();
    await expect(
      service.avatar(
        { id: 'u' } as any,
        {
          buffer: Buffer.alloc(1),
          size: 2097153,
          mimetype: 'image/png',
        } as any,
      ),
    ).rejects.toThrow();
    expect(storage.upload).not.toHaveBeenCalled();
  });
  it('decodes and re-encodes image under server user path; returns no storage key', async () => {
    const { service, storage, db } = setup();
    const buffer = await sharp({
      create: { width: 2, height: 2, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    const result = await service.avatar(
      { id: 'u', tokenVersion: 0 } as any,
      {
        buffer,
        size: buffer.length,
        mimetype: 'image/png',
        originalname: '../../evil',
      } as any,
    );
    expect(storage.upload.mock.calls[0][0].originalname).toMatch(
      /^wx-avatar\/u\/[a-f0-9-]+\.webp$/,
    );
    expect(db.wxFile.create.mock.calls[0][0].data.wxUserId).toBe('u');
    expect(result).toEqual({ id: 'f', url: 'https://avatar' });
  });
  it('cleans storage if database fails and refuses disabled uploads', async () => {
    const { service, storage, db } = setup();
    const buffer = await sharp({
      create: { width: 1, height: 1, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    db.wxFile.create.mockRejectedValue(new Error('db failure'));
    await expect(
      service.avatar(
        { id: 'u', tokenVersion: 0 } as any,
        { buffer, size: buffer.length } as any,
      ),
    ).rejects.toThrow('db failure');
    expect(storage.delete).toHaveBeenCalledWith('private/key');
    db.wxUser.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.avatar(
        { id: 'u', tokenVersion: 0 } as any,
        { buffer, size: buffer.length } as any,
      ),
    ).rejects.toThrow('登录已失效');
  });
});
