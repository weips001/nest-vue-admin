import {
  Global,
  Logger,
  Module,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { createCacheModuleOptions } from '@app/cache/cache/cache-options.factory';
import { ExcelExportService } from '@/common/class/export.class';
import { CacheModeEnum } from '@app/config/enums/config.enum';
import { HttpExceptionFilter } from '@app/common/filters/exception.filter';
import { DemoEnvironmentGuard } from '@/common/guards/demo.guard';
import { DevOnlyGuard } from '@/common/guards/devOnly.guard';
import { JwtAuthGuard } from '@/common/guards/jwtAuth.guard';
import { ActionInterceptor } from '@/common/interceptors/action.interceptor';
import { DataScopeService } from '@/common/services/data-scope.service';
import {
  CacheConfigType,
  RedisConfigType,
  ThrottlerConfigType,
} from '@app/config/types/config.type';
import { getConfig } from '@app/config/config/config';
import { envValidationSchema } from '@app/config/config/config.validation';
import { CacheModule } from '@nestjs/cache-manager';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from '@app/database';
import { PermissionGuard } from './guards/permission.guard';
import { ResponseInterceptor } from '@app/common/interceptors/response.interceptor';

const logger = new Logger('CacheModule');

@Global()
@Module({
  imports: [
    // 定时任务模块
    ScheduleModule.forRoot(),
    // 配置模块
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [getConfig],
      validationSchema: envValidationSchema,
      validationOptions: {
        // 允许有未定义的字段
        allowUnknown: true,
        // 遇到错误不立即停止，而是收集所有错误一次性抛出
        abortEarly: false,
      },
    }),
    // prisma 模块
    DatabaseModule,
    // 限流模块
    ThrottlerModule.forRootAsync({
      useFactory: (configService: ConfigService) => {
        const throttlerConfig =
          configService.get<ThrottlerConfigType>('throttler')!;
        return [
          {
            ttl: throttlerConfig.ttl * 1000,
            limit: throttlerConfig.limit,
          },
        ];
      },
      inject: [ConfigService],
    }),
    CacheModule.registerAsync({
      useFactory: async (configService: ConfigService) => {
        const cacheConfig = configService.get<CacheConfigType>('cache')!;

        if (cacheConfig.mode === CacheModeEnum.REDIS) {
          const redisConfig = configService.get<RedisConfigType>('redis')!;
          const options = await createCacheModuleOptions({
            cache: cacheConfig,
            redis: redisConfig,
          });
          logger.log('Redis connected successfully');
          return options;
        } else {
          logger.log('Cache is using Memory Cache');
          return await createCacheModuleOptions({
            cache: cacheConfig,
          });
        }
      },
      isGlobal: true,
      inject: [ConfigService],
    }),
  ],
  providers: [
    ExcelExportService,
    DataScopeService,
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    },
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionGuard,
    },
    {
      provide: APP_GUARD,
      useClass: DemoEnvironmentGuard,
    },
    {
      provide: APP_GUARD,
      useClass: DevOnlyGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ActionInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
  ],
  exports: [ExcelExportService, DataScopeService],
})
export class CommonModule {}
