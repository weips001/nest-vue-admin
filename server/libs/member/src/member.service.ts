import { ApiException, PaginationDto } from '@app/common';
import { PrismaService } from '@app/database';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CurrentWxUserType } from './member.types';

@Injectable()
export class MemberService {
  constructor(private readonly prisma: PrismaService) {}

  async me(id: string) {
    const user = await this.prisma.wxUser.findUnique({
      where: { id },
      include: { avatarFile: true },
    });
    if (!user) throw new ApiException('用户不存在', 404);
    return {
      id: user.id,
      nickName: user.nickName,
      avatarFileId: user.avatarFile?.id || null,
      avatarUrl: user.avatarFile?.url || '',
    };
  }

  async updateMe(
    current: CurrentWxUserType,
    data: { nickName?: string; avatarFileId?: string },
  ) {
    await this.prisma.$transaction(async (tx) => {
      // Lock the member before ownership checks so disabling cannot race a profile write.
      const active = await tx.wxUser.updateMany({
        where: {
          id: current.id,
          status: '0',
          tokenVersion: current.tokenVersion,
        },
        data: { updatedAt: new Date() },
      });
      if (!active.count) throw new ApiException('登录已失效', 401);
      if (
        data.avatarFileId &&
        !(await tx.wxFile.findFirst({
          where: { id: data.avatarFileId, wxUserId: current.id },
        }))
      )
        throw new ApiException('头像文件不存在', 400);
      await tx.wxUser.update({ where: { id: current.id }, data });
    });
    return this.me(current.id);
  }

  async list(
    query: PaginationDto & { id?: string; nickName?: string; status?: string },
  ) {
    const where: Prisma.WxUserWhereInput = {
      ...(query.id ? { id: query.id } : {}),
      ...(query.nickName ? { nickName: { contains: query.nickName } } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [list, total] = await this.prisma.$transaction([
      this.prisma.wxUser.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          nickName: true,
          provider: true,
          status: true,
          remark: true,
          lastLoginAt: true,
          createdAt: true,
          avatarFile: { select: { url: true } },
        },
      }),
      this.prisma.wxUser.count({ where }),
    ]);
    return { list, total };
  }

  async detail(id: string) {
    const user = await this.prisma.wxUser.findUnique({
      where: { id },
      select: {
        id: true,
        nickName: true,
        provider: true,
        status: true,
        remark: true,
        lastLoginAt: true,
        createdAt: true,
        avatarFile: { select: { url: true } },
      },
    });
    if (!user) throw new ApiException('用户不存在', 404);
    return user;
  }

  async updateAdmin(id: string, data: { status?: string; remark?: string }) {
    return this.prisma.$transaction(async (tx) => {
      if (
        !(await tx.wxUser.findUnique({ where: { id }, select: { id: true } }))
      )
        throw new ApiException('用户不存在', 404);
      const user = await tx.wxUser.update({
        where: { id },
        data: {
          ...data,
          ...(data.status === '1' ? { tokenVersion: { increment: 1 } } : {}),
        },
        select: { id: true, status: true, remark: true },
      });
      if (data.status === '1')
        await tx.wxSession.updateMany({
          where: { wxUserId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      return user;
    });
  }
}
