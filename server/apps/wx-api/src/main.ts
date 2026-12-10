import { getWxConfig } from '@app/config/wx.config';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import path from 'node:path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  app.use(helmet());
  app.setGlobalPrefix('wx');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  const config = app.get(ConfigService);
  if (process.env.NODE_ENV === 'development') {
    const swagger = new DocumentBuilder()
      .setTitle('小程序 API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'wx/docs',
      app,
      SwaggerModule.createDocument(app, swagger),
    );
  }
  if ((config.get<string>('upload.mode') || 'local') === 'local') {
    const folder = config.get<string>('upload.local.folder') || 'uploads';
    app.useStaticAssets(path.resolve(process.cwd(), folder), {
      prefix: config.get<string>('upload.local.prefix') || '/uploads',
    });
  }
  await app.listen(getWxConfig().port);
}
void bootstrap();
