import { Original, Public } from '@app/common';
import { PaymentService } from '@app/payment';
import type { RawBodyRequest } from '@nestjs/common';
import {
  ArgumentsHost,
  Catch,
  Controller,
  ExceptionFilter,
  HttpException,
  Post,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

@Catch()
export class WechatNotifyFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    response
      .status(status >= 400 ? status : 500)
      .json({ code: 'FAIL', message: '通知处理失败，请重试' });
  }
}
@Public()
@Original()
@SkipThrottle()
@UseFilters(WechatNotifyFilter)
@Controller('payments')
export class PaymentNotifyController {
  constructor(private readonly payment: PaymentService) {}
  @Post('notify')
  async paymentNotify(
    @Req() request: RawBodyRequest<Request>,
    @Res() response: Response,
  ) {
    await this.payment.notify(
      request.headers,
      request.rawBody || Buffer.alloc(0),
      'payment',
    );
    response.status(204).send();
  }
  @Post('refunds/notify')
  async refundNotify(
    @Req() request: RawBodyRequest<Request>,
    @Res() response: Response,
  ) {
    await this.payment.notify(
      request.headers,
      request.rawBody || Buffer.alloc(0),
      'refund',
    );
    response.status(204).send();
  }
}
