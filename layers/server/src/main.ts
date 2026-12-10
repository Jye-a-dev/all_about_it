import type { Server } from 'node:http';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule, ObserveInstrument } from './app.module.js';
import { configureHttpHardening, shouldMountSwagger } from './common/security/http-hardening.js';
import type { EnvConfig } from './config/env.validation.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    // Built-in parser disabled: configureHttpHardening registers json/urlencoded with a 1MB limit.
    bodyParser: false,
    instrument: ObserveInstrument,
    bufferLogs: true,
  });
  app.useLogger(app.get(PinoLogger));

  const configService = app.get(ConfigService<EnvConfig, true>);
  const nodeEnv = configService.get('NODE_ENV', { infer: true });
  const port = configService.get('PORT', { infer: true });
  const appUrl = configService.get('APP_URL', { infer: true });
  const apiPrefix = configService.get('API_PREFIX', { infer: true });
  const swaggerPath = configService.get('SWAGGER_PATH', { infer: true });
  const enableSwagger = configService.get('ENABLE_SWAGGER', { infer: true });

  // Helmet + json/urlencoded({ limit: '1mb' }) + strict CORS whitelist + global pipe/filter/
  // interceptor + Swagger (mounted only when NODE_ENV !== 'production').
  configureHttpHardening(app, {
    nodeEnv,
    apiPrefix,
    corsAllowedOrigins: configService.get('CORS_ALLOWED_ORIGINS', { infer: true }),
    clientPortalUrl: configService.get('CLIENT_PORTAL_URL', { infer: true }),
    enableSwagger,
    swaggerPath,
  });

  await app.listen(port, '0.0.0.0');

  const httpServer = app.getHttpServer() as Server;
  httpServer.setTimeout(180_000);
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  Logger.log(
    shouldMountSwagger(nodeEnv, enableSwagger)
      ? `Server: ${appUrl}/${apiPrefix} | Swagger: ${appUrl}/${swaggerPath}`
      : `Server: ${appUrl}/${apiPrefix} | Swagger: disabled`,
    'Bootstrap',
  );
}

await bootstrap();
