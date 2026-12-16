import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import { translatePgError } from "./pg-errors";

const DEFAULT_MESSAGES: Record<number, string> = {
  400: "La solicitud no es válida",
  401: "Sesión no iniciada",
  403: "No tenés permiso para esta acción",
  404: "No se encontró el recurso",
  405: "Método no permitido",
  409: "La operación entra en conflicto con los datos existentes",
  413: "El contenido enviado es demasiado grande",
  415: "Tipo de contenido no soportado",
  429: "Demasiadas solicitudes, intentá de nuevo más tarde",
  503: "Servicio no disponible",
};
export const INTERNAL_ERROR_MESSAGE = "Ocurrió un error, intentá de nuevo";

/**
 * Todo error sale como `{ "error": "..." }` sin `statusCode`.
 * - Respeta `{ error }` (auth, ValidationPipe, módulos) o `{ message }` propios.
 * - El formato por defecto de Nest (con `statusCode`, mensajes en inglés) se
 *   reemplaza por un texto en español según el status.
 * - Errores de pg no capturados se traducen; nunca se envía su mensaje crudo.
 * - Cualquier otro error: 500 genérico y el detalle real solo al log.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("Excepciones");

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    const { status, error } = this.resolve(exception);

    if (status === 503) {
      this.logger.warn(`503: ${error}`);
    } else if (status >= 500) {
      const err = exception as Error;
      this.logger.error(err?.message ?? String(exception), err?.stack);
    }
    if (response.headersSent) return;
    response.status(status).json({ error });
  }

  private resolve(exception: unknown): { status: number; error: string } {
    if (exception instanceof HttpException) {
      return this.fromHttp(exception.getStatus(), exception.getResponse());
    }

    const pgException = translatePgError(exception);
    if (pgException) {
      return this.fromHttp(pgException.getStatus(), pgException.getResponse());
    }

    // Errores http-errors del body-parser de Express (JSON malformado, etc.).
    const e = exception as {
      status?: number;
      statusCode?: number;
      type?: string;
    } | null;
    const status = e?.status ?? e?.statusCode;
    if (typeof status === "number" && status >= 400 && status < 500) {
      if (e?.type === "entity.parse.failed") {
        return { status: 400, error: "El JSON enviado no es válido" };
      }
      return { status, error: DEFAULT_MESSAGES[status] ?? DEFAULT_MESSAGES[400] };
    }

    return { status: 500, error: INTERNAL_ERROR_MESSAGE };
  }

  private fromHttp(status: number, body: unknown) {
    if (status >= 500 && status !== 503) {
      return { status, error: INTERNAL_ERROR_MESSAGE };
    }
    if (typeof body === "object" && body !== null && !("statusCode" in body)) {
      const b = body as { error?: unknown; message?: unknown };
      if (typeof b.error === "string" && b.error) {
        return { status, error: b.error };
      }
      if (typeof b.message === "string" && b.message) {
        return { status, error: b.message };
      }
    }
    // Nest envuelve los errores del body-parser en BadRequestException(err.message).
    if (
      status === 400 &&
      typeof (body as { message?: unknown })?.message === "string" &&
      /json/i.test((body as { message: string }).message)
    ) {
      return { status, error: "El JSON enviado no es válido" };
    }
    return {
      status,
      error: DEFAULT_MESSAGES[status] ?? DEFAULT_MESSAGES[400],
    };
  }
}
