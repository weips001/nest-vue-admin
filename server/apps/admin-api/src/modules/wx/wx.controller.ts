import { Permission } from '@/common/decorators/permission.decorator';
import { User } from '@/common/decorators/user.decorator';
import type { CurrentUserType } from '@/common/types/auth.type';
import { MemberService } from '@app/member';
import { PaymentService } from '@app/payment';
import { Body, Controller, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RefundDto, UpdateWxUserRemarkDto, UpdateWxUserStatusDto, WxPaymentQueryDto, WxUserQueryDto } from './wx.dto';

@ApiTags('小程序会员') @ApiBearerAuth() @Controller('wx-user')
export class WxUserController {
  constructor(private readonly member: MemberService) {}
  @Get() @Permission('wx:user:list') @ApiOperation({ summary: '会员列表' })
  list(@Query() query: WxUserQueryDto) { return this.member.list(query); }
  @Get(':id') @Permission('wx:user:detail') @ApiOperation({ summary: '会员详情' })
  detail(@Param('id') id: string) { return this.member.detail(id); }
  @Put(':id/status') @Permission('wx:user:status') @ApiOperation({ summary: '启停会员并撤销登录会话' })
  status(@Param('id') id: string, @Body() body: UpdateWxUserStatusDto) { return this.member.updateAdmin(id, { status: body.status }); }
  @Put(':id/remark') @Permission('wx:user:update') @ApiOperation({ summary: '编辑会员备注' })
  remark(@Param('id') id: string, @Body() body: UpdateWxUserRemarkDto) { return this.member.updateAdmin(id, { remark: body.remark }); }
}

@ApiTags('小程序支付') @ApiBearerAuth() @Controller('wx-payment')
export class WxPaymentController {
  constructor(private readonly payment: PaymentService) {}
  @Get() @Permission('wx:payment:list') @ApiOperation({ summary: '支付记录列表' })
  list(@Query() query: WxPaymentQueryDto) { return this.payment.list(query); }
  @Get(':id') @Permission('wx:payment:detail') @ApiOperation({ summary: '支付记录详情' })
  detail(@Param('id') id: string) { return this.payment.detail(id); }
  @Post(':id/sync') @Permission('wx:payment:sync') @ApiOperation({ summary: '向支付渠道核对状态' })
  sync(@Param('id') id: string) { return this.payment.sync(id); }
  @Post(':id/refund') @Permission('wx:payment:refund') @ApiOperation({ summary: '按原订单金额全额退款' })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  refund(@Param('id') id: string, @Body() body: RefundDto, @Headers('idempotency-key') key: string, @User() admin: CurrentUserType) { return this.payment.refund(id, admin.id, body.reason, key); }
}
