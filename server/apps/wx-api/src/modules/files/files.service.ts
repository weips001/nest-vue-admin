import { ApiException } from '@app/common';
import { PrismaService } from '@app/database';
import type { CurrentWxUserType } from '@app/member';
import { UploadCommonService } from '@app/storage';
import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadCommonService,
  ) {}
  async avatar(current: CurrentWxUserType, file?: Express.Multer.File) {
    if (
      !file?.buffer?.length ||
      file.size > 2 * 1024 * 1024 ||
      file.buffer.length > 2 * 1024 * 1024
    )
      throw new ApiException('请选择不超过2MB的头像图片', 400);
    let buffer: Buffer;
    try {
      const metadata = await sharp(file.buffer, {
        limitInputPixels: 16000000,
        failOn: 'warning',
      }).metadata();
      if (
        !metadata.format ||
        !['jpeg', 'png', 'webp'].includes(metadata.format) ||
        (metadata.pages || 1) !== 1
      )
        throw new Error('unsupported image');
      buffer = await sharp(file.buffer, {
        limitInputPixels: 16000000,
        failOn: 'warning',
      })
        .rotate()
        .resize({
          width: 1024,
          height: 1024,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw new ApiException('仅支持有效的JPEG、PNG或WebP静态图片', 400);
    }
    const storage = this.uploads.createStorage();
    const saved = await storage.upload({
      ...file,
      buffer,
      size: buffer.length,
      mimetype: 'image/webp',
      originalname: `wx-avatar/${current.id}/${randomUUID()}.webp`,
    });
    try {
      return await this.prisma.$transaction(async (tx) => {
        const active = await tx.wxUser.updateMany({
          where: {
            id: current.id,
            status: '0',
            tokenVersion: current.tokenVersion,
          },
          data: { updatedAt: new Date() },
        });
        if (!active.count) throw new ApiException('登录已失效', 401);
        return tx.wxFile.create({
          data: {
            wxUserId: current.id,
            key: saved.key,
            url: saved.url,
            mime: 'image/webp',
            size: buffer.length,
          },
          select: { id: true, url: true },
        });
      });
    } catch (error) {
      try {
        await storage.delete(saved.key);
      } catch {
        this.logger.error('Avatar upload rollback cleanup failed');
      }
      throw error;
    }
  }
}
