import { PaymentModule, PaymentService } from '@app/payment';
import { DynamicModule, Injectable, Module } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PaymentNotifyController } from './payment-notify.controller';
import { MockPaymentController, PaymentController } from './payment.controller';
@Injectable()
class PaymentReconcileScheduler {
  private running = false;
  constructor(private readonly payment: PaymentService) {}
  @Cron('*/60 * * * * *')
  async tick() {
    if (this.running || this.payment.config.mode === 'disabled') return;
    this.running = true;
    try {
      await this.payment.reconcile();
    } finally {
      this.running = false;
    }
  }
}
@Module({})
export class PaymentHttpModule {
  static register(): DynamicModule {
    const mock =
      process.env.WX_PAY_MODE === 'mock' &&
      ['development', 'test'].includes(process.env.NODE_ENV || '');
    return {
      module: PaymentHttpModule,
      imports: [PaymentModule],
      controllers: [
        PaymentController,
        PaymentNotifyController,
        ...(mock ? [MockPaymentController] : []),
      ],
      providers: [PaymentReconcileScheduler],
    };
  }
}
