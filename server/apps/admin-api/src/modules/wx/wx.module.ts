import { MemberModule } from '@app/member';
import { PaymentModule } from '@app/payment';
import { Module } from '@nestjs/common';
import { WxPaymentController, WxUserController } from './wx.controller';

@Module({ imports: [MemberModule, PaymentModule], controllers: [WxUserController, WxPaymentController] })
export class WxModule {}
