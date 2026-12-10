import { getPaymentConfig } from '@app/config/payment.config';
import { DatabaseModule } from '@app/database';
import { Module } from '@nestjs/common';
import { PAYMENT_CONFIG, PaymentService } from './payment.service';
@Module({
  imports: [DatabaseModule],
  providers: [
    { provide: PAYMENT_CONFIG, useFactory: () => getPaymentConfig() },
    PaymentService,
  ],
  exports: [PaymentService],
})
export class PaymentModule {}
export { PaymentService } from './payment.service';
