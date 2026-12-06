import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(
  app: INestApplication,
  swaggerPath: string,
  nodeEnv = 'development',
): void {
  const normalizedPath = swaggerPath.replace(/^\/+/, '');

  const builder = new DocumentBuilder()
    .setTitle('NestJS Production Template API')
    .setDescription('Production-ready NestJS REST API documentation')
    .setVersion('1.0.0')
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

  if (nodeEnv !== 'production') {
    builder.addBasicAuth(
      {
        type: 'http',
        scheme: 'basic',
        description:
          'Dev local only: nhập dev_username bất kỳ (vd: manual_admin) và password bất kỳ',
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
