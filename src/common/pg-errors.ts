import {
  BadRequestException,
  ConflictException,
  HttpException,
} from "@nestjs/common";

type PgCode = "23503" | "23505" | "23514" | "22P02" | "22007";

const DEFAULTS: Record<PgCode, { status: 400 | 409; message: string }> = {
  "23503": {
    status: 409,
    message:
      "No se puede completar la operación porque el registro está relacionado con otros datos",
  },
  "23505": { status: 409, message: "Ya existe un registro con esos datos" },
  "23514": { status: 400, message: "Hay un valor que no está permitido" },
  "22P02": { status: 400, message: "Hay un valor con formato no válido" },
  "22007": { status: 400, message: "Hay una fecha con formato no válido" },
};

/** true si el error parece venir de PostgreSQL (código SQLSTATE de 5 caracteres). */
export function isPgError(error: unknown): error is { code: string } {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[0-9A-Z]{5}$/.test(code);
}

/**
 * Traduce un error de pg a una excepción de Nest con mensaje en español.
 * `messages` permite que cada módulo pase su propio texto por código, p. ej.
 * `{ "23503": "No se puede eliminar el cliente ..." }`.
 * Devuelve `null` si el error no es uno de los códigos mapeados.
 */
export function translatePgError(
  error: unknown,
  messages: Partial<Record<PgCode, string>> = {},
): HttpException | null {
  if (!isPgError(error) || !(error.code in DEFAULTS)) return null;
  const def = DEFAULTS[error.code as PgCode];
  const body = { error: messages[error.code as PgCode] ?? def.message };
  return def.status === 409
    ? new ConflictException(body)
    : new BadRequestException(body);
}
