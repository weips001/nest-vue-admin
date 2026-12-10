import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

/** Avoid logging request URLs, bodies or upstream errors containing login credentials. */
@Catch()
export class WxExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(WxExceptionFilter.name);
  catch(error: unknown, host: ArgumentsHost) {
    const status = error instanceof HttpException ? error.getStatus() : 500;
    let message: unknown = '服务暂不可用，请稍后重试';
    if (error instanceof HttpException) {
      const response = error.getResponse();
      message =
        typeof response === 'string'
          ? response
          : (response as { message?: unknown }).message || message;
    } else this.logger.error('Unhandled wx-api request failure');
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ code: status, message, data: null });
  }
}
