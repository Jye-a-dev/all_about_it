import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(app: INestApplication, swaggerPath: string): void {
  const normalizedPath = swaggerPath.replace(/^\/+/, '');

  const config = new DocumentBuilder()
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
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup(normalizedPath, app, document, {
    jsonDocumentUrl: `${normalizedPath}-json`,
    swaggerOptions: {
      persistAuthorization: true,
    },
  });
}
