import type { Server } from 'node:http';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule, ObserveInstrument } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { TransformInterceptor } from './common/interceptors/transform.interceptor.js';
import { setupSwagger } from './common/swagger/swagger.config.js';
import type { EnvConfig } from './config/env.validation.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    instrument: ObserveInstrument,
    bufferLogs: true,
  });
  app.useLogger(app.get(PinoLogger));

  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));

  const configService = app.get(ConfigService<EnvConfig, true>);
  const nodeEnv = configService.get('NODE_ENV', { infer: true });
  const port = configService.get('PORT', { infer: true });
  const appUrl = configService.get('APP_URL', { infer: true });
  const apiPrefix = configService.get('API_PREFIX', { infer: true });
  const swaggerPath = configService.get('SWAGGER_PATH', { infer: true });
  const enableSwagger = configService.get('ENABLE_SWAGGER', { infer: true });
  const corsAllowedOrigins = configService.get('CORS_ALLOWED_ORIGINS', { infer: true });

  app.use(helmet());
  app.enableCors({
    origin: corsAllowedOrigins
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
    credentials: true,
  });

  app.setGlobalPrefix(apiPrefix);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  if (enableSwagger) {
    setupSwagger(app, swaggerPath, nodeEnv);
  }

  await app.listen(port, '0.0.0.0');

  const httpServer = app.getHttpServer() as Server;
  httpServer.setTimeout(180_000);
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  Logger.log(
    enableSwagger
      ? `Server: ${appUrl}/${apiPrefix} | Swagger: ${appUrl}/${swaggerPath}`
      : `Server: ${appUrl}/${apiPrefix} | Swagger: disabled`,
    'Bootstrap',
  );
}

await bootstrap();
