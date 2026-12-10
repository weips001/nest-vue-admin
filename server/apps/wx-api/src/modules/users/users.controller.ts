import type { CurrentWxUserType } from '@app/member';
import { MemberService } from '@app/member';
import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, IsUUID, Length, ValidateIf } from 'class-validator';
import { WxUser } from '../../common/decorators/wx-user.decorator';

export class UpdateMeDto {
  @ApiPropertyOptional({ description: '昵称', minLength: 1, maxLength: 30 })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 30)
  nickName?: string;
  @ApiPropertyOptional({ description: '本人已上传的头像文件编号' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsUUID()
  avatarFileId?: string;
}

@ApiTags('小程序用户')
@Controller('users')
export class UsersController {
  constructor(private readonly members: MemberService) {}
  @Get('me')
  @ApiOperation({ summary: '当前用户资料' })
  me(@WxUser() user: CurrentWxUserType) {
    return this.members.me(user.id);
  }
  @Put('me')
  @ApiOperation({ summary: '更新当前用户资料' })
  update(@WxUser() user: CurrentWxUserType, @Body() dto: UpdateMeDto) {
    return this.members.updateMe(user, dto);
  }
}
