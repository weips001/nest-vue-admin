import { ResponseInterceptor } from '@app/common';
import { getConfig } from '@app/config/config/config';
import { getPaymentConfig } from '@app/config/payment.config';
import { getWxConfig } from '@app/config/wx.config';
import { DatabaseModule } from '@app/database';
import { MemberModule } from '@app/member';
import { UploadCommonModule } from '@app/storage';
import { WechatService } from '@app/wechat';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { WxExceptionFilter } from './common/filters/wx-exception.filter';
import { WxAuthGuard } from './common/guards/wx-auth.guard';
import {
  AuthController,
  MockAuthController,
} from './modules/auth/auth.controller';
import { WxAuthService } from './modules/auth/auth.service';
import { FilesController } from './modules/files/files.controller';
import { FilesService } from './modules/files/files.service';
import { PaymentHttpModule } from './modules/payment/payment.module';
import { UsersController } from './modules/users/users.controller';

const config = ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: ['.env'],
  load: [getConfig, () => ({ wx: getWxConfig(), payment: getPaymentConfig() })],
});

@Module({
  imports: [
    config,
    DatabaseModule,
    MemberModule,
    UploadCommonModule,
    JwtModule.register({}),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    ScheduleModule.forRoot(),
    PaymentHttpModule.register(),
  ],
  controllers: [
    AppController,
    AuthController,
    UsersController,
    FilesController,
    ...(process.env.WX_AUTH_MODE === 'mock' &&
    ['development', 'test'].includes(process.env.NODE_ENV || '')
      ? [MockAuthController]
      : []),
  ],
  providers: [
    WxAuthService,
    WechatService,
    FilesService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: WxAuthGuard },
    { provide: APP_FILTER, useClass: WxExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
