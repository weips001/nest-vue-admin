import { Public } from '@app/common';
import type { PaymentConfig } from '@app/config/payment.config';
import type { WxConfig } from '@app/config/wx.config';
import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('小程序基础')
@Controller()
export class AppController {
  constructor(private readonly config: ConfigService) {}
  @Get('health')
  @Public()
  @ApiOperation({ summary: '小程序服务健康检查' })
  health() {
    return { status: 'ok' };
  }
  @Get('home')
  @Public()
  @ApiOperation({ summary: '模板首页信息' })
  home() {
    return {
      title: '小程序通用模板',
      description: '微信登录、个人资料和支付体验',
      authMode: this.config.get<WxConfig>('wx')!.authMode,
      paymentMode: this.config.get<PaymentConfig>('payment')!.mode,
    };
  }
}
