import { PaginationDto } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class WxUserQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: '用户编号' }) @IsOptional() @IsString() @MaxLength(36) id?: string;
  @ApiPropertyOptional({ description: '昵称' }) @IsOptional() @IsString() @MaxLength(30) nickName?: string;
  @ApiPropertyOptional({ description: '启用状态' }) @IsOptional() @IsIn(['0', '1']) status?: string;
}
export class UpdateWxUserStatusDto {
  @ApiProperty({ description: 'enableStatus 字典值' }) @IsIn(['0', '1']) status: string;
}
export class UpdateWxUserRemarkDto {
  @ApiProperty({ description: '管理员备注', maxLength: 500 }) @IsString() @MaxLength(500) remark: string;
}
export class WxPaymentQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: '用户编号' }) @IsOptional() @IsString() @MaxLength(36) wxUserId?: string;
  @ApiPropertyOptional({ description: '商户订单号' }) @IsOptional() @IsString() @MaxLength(32) outTradeNo?: string;
  @ApiPropertyOptional({ description: '支付渠道' }) @IsOptional() @IsIn(['mock', 'wechat']) provider?: string;
  @ApiPropertyOptional({ description: '支付状态' }) @IsOptional() @IsIn(['CREATED', 'PAYING', 'PAID', 'CLOSED']) status?: string;
  @ApiPropertyOptional({ description: '退款状态' }) @IsOptional() @IsIn(['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CLOSED', 'ABNORMAL']) refundStatus?: string;
}
export class RefundDto {
  @ApiProperty({ description: '全额退款原因', minLength: 1, maxLength: 80 })
  @IsString() @Matches(/\S/) @MaxLength(80) reason: string;
}
