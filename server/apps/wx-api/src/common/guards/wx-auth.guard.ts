import { ApiException, PUBLIC_KEY } from '@app/common';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { WxAuthService } from '../../modules/auth/auth.service';

@Injectable()
export class WxAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: WxAuthService,
  ) {}
  async canActivate(context: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context.switchToHttp().getRequest<Request>();
    const match = /^Bearer ([^\s]+)$/i.exec(
      request.headers.authorization || '',
    );
    if (!match) throw new ApiException('请先登录', 401);
    Object.assign(request, { wxUser: await this.auth.authenticate(match[1]) });
    return true;
  }
}
