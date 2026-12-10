import { Global, Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import { PrismaModule, PrismaService } from 'nestjs-prisma';
import { PrismaConfigService } from './prismaService/prismaConfigService';
@Injectable()
class DatabaseLogs implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}
  onModuleInit() {
    const logger = new Logger('Prisma');
    this.prisma.$on('warn', (event: any) => logger.warn(event.message));
    this.prisma.$on('error', () => logger.error('Database operation failed'));
  }
}
@Global()
@Module({ imports: [PrismaModule.forRootAsync({ isGlobal: true, useClass: PrismaConfigService })], providers: [DatabaseLogs], exports: [PrismaModule] })
export class DatabaseModule {}
export { PrismaService } from 'nestjs-prisma';
