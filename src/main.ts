import {
  BadRequestException,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(helmet());
  app.enableCors({
    origin: (process.env.CORS_ORIGINS || 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim()),
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        const first = (list: ValidationError[]): string | undefined => {
          for (const err of list) {
            if (err.constraints) {
              if (err.constraints.whitelistValidation) {
                return `El campo "${err.property}" no está permitido`;
              }
              return Object.values(err.constraints)[0];
            }
            const nested = err.children && first(err.children);
            if (nested) return nested;
          }
          return undefined;
        };
        return new BadRequestException({
          error: first(errors) || 'Datos no válidos',
        });
      },
    }),
  );

  const port = Number(process.env.PORT || 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`Gesnova API disponible en http://localhost:${port}/api`);
}

bootstrap();
