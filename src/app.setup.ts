import {
  BadRequestException,
  INestApplication,
  ValidationError,
  ValidationPipe,
} from "@nestjs/common";
import helmet from "helmet";
import { AllExceptionsFilter } from "./common/all-exceptions.filter";

/** Configuración compartida por main.ts y los tests e2e. */
export function configureApp(app: INestApplication) {
  app.use(helmet());
  app.enableCors({
    origin: (process.env.CORS_ORIGINS || "http://localhost:5173")
      .split(",")
      .map((origin) => origin.trim()),
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-Gesnova-Token"],
    credentials: true,
  });

  app.setGlobalPrefix("api");
  app.useGlobalFilters(new AllExceptionsFilter());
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
          error: first(errors) || "Datos no válidos",
        });
      },
    }),
  );
}
