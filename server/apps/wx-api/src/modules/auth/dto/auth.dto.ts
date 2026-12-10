import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class LoginDto {
  @ApiProperty({ description: 'wx.login 返回的一次性 code' })
  @IsString()
  @Length(1, 256)
  code: string;
}
export class RefreshDto {
  @ApiProperty({ description: '刷新令牌' })
  @IsString()
  @Length(1, 4096)
  refreshToken: string;
}
