import type { CurrentWxUserType } from '@app/member';
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const WxUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CurrentWxUserType =>
    context.switchToHttp().getRequest<{ wxUser: CurrentWxUserType }>().wxUser,
);
