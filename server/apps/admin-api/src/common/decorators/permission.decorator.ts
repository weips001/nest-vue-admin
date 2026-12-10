import { SetMetadata } from '@nestjs/common';
import { PERMISSION_KEY } from '@app/common/constants/decorator.constant';

export const Permission = (authKey: string) => {
  return SetMetadata(PERMISSION_KEY, authKey);
};
