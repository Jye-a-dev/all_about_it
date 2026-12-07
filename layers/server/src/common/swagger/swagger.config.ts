import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(
  app: INestApplication,
  swaggerPath: string,
  nodeEnv = 'development',
): void {
  const normalizedPath = swaggerPath.replace(/^\/+/, '');

  const builder = new DocumentBuilder()
    .setTitle('AllAboutIT Core API')
    .setDescription(
      'AllAboutIT v_0.0.1 Layer 3 Core API — Tech Stacks, Architecture Presets, Skill Tree, CMS Sync & Auth',
    )
    .setVersion('0.0.1')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        in: 'header',
        description: 'Enter JWT access token',
      },
      'access-token',
    );

  if (nodeEnv === 'development') {
    builder.addBasicAuth(
      {
        type: 'http',
        scheme: 'basic',
        description:
          'Local dev only: dùng POST /api/v1/auth/login với DEV_ADMIN_EMAIL & DEV_ADMIN_PASSWORD để lấy JWT Admin, hoặc nhập dev_username tại đây',
      },
      'dev-basic',
    );
  }

  const config = builder.build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup(normalizedPath, app, document, {
    jsonDocumentUrl: `${normalizedPath}-json`,
    swaggerOptions: {
      persistAuthorization: true,
    },
  });
}
