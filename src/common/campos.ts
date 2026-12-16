import { Transform } from "class-transformer";
import { isEmail, ValidateBy, ValidateIf } from "class-validator";

/**
 * Definición declarativa de los campos de un DTO. Cada campo genera UN solo
 * validador con UN solo mensaje en español (`El campo "x" ...`), de modo que el
 * `exceptionFactory` de app.setup.ts siempre devuelve el mensaje correcto.
 * Los campos no declarados los rechaza `forbidNonWhitelisted`
 * (`El campo "x" no está permitido`).
 */
export type Campo = {
  tipo: "texto" | "entero" | "numero" | "fecha" | "id" | "enum";
  /** Obligatorio en POST (en PATCH todo es opcional). */
  requerido?: boolean;
  /** Acepta null; en strings, "" pasa a null. */
  nullable?: boolean;
  min?: number;
  max?: number;
  /** texto: formato email. */
  email?: boolean;
  /** numero: el rango es parte del mensaje (p. ej. rendimiento 0 a 100). */
  acotado?: boolean;
  /** entero que llega por query string ("12" -> 12). */
  query?: boolean;
  valores?: readonly string[];
};

type Opc = Pick<Campo, "requerido" | "nullable">;

export const texto = (
  max: number,
  o: Opc & { email?: boolean } = {},
): Campo => ({
  tipo: "texto",
  max,
  ...o,
});
export const entero = (
  min: number,
  max: number,
  o: Opc & { query?: boolean } = {},
): Campo => ({
  tipo: "entero",
  min,
  max,
  ...o,
});
export const numero = (
  min: number,
  max: number,
  o: Opc & { acotado?: boolean } = {},
): Campo => ({
  tipo: "numero",
  min,
  max,
  ...o,
});
export const fecha = (o: Opc = {}): Campo => ({ tipo: "fecha", ...o });
export const idRef = (o: Opc = {}): Campo => ({ tipo: "id", ...o });
export const lista = (valores: readonly string[], o: Opc = {}): Campo => ({
  tipo: "enum",
  valores,
  ...o,
});

/** Montos: NUMERIC(15,2) y NUMERIC(12,2) del esquema. */
export const MAX_MONTO = 9_999_999_999_999.99;
export const MAX_CANTIDAD = 9_999_999_999.99;

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

export function fechaValida(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  const m = FECHA.exec(valor);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(Date.UTC(y, mo - 1, d));
  return (
    y >= 1900 &&
    fecha.getUTCFullYear() === y &&
    fecha.getUTCMonth() === mo - 1 &&
    fecha.getUTCDate() === d
  );
}

/** null si el valor es válido; si no, el mensaje. */
export function validarCampo(
  nombre: string,
  c: Campo,
  v: unknown,
): string | null {
  const campo = `El campo "${nombre}"`;

  if (v === null && c.nullable) return null;
  if (v === undefined || v === null || v === "") {
    if (c.requerido || c.tipo === "texto") return `${campo} es obligatorio`;
    // sigue: un null/"" en un campo con valor por defecto cae en su mensaje de tipo.
  }

  switch (c.tipo) {
    case "texto":
      if (typeof v !== "string") return `${campo} debe ser texto`;
      if (v.length > (c.max ?? 0)) {
        return `${campo} debe tener hasta ${c.max} caracteres`;
      }
      if (c.email && !isEmail(v)) return `${campo} no tiene un formato válido`;
      return null;
    case "entero":
      if (
        typeof v !== "number" ||
        !Number.isInteger(v) ||
        v < (c.min ?? 0) ||
        v > (c.max ?? Number.MAX_SAFE_INTEGER)
      ) {
        return `${campo} debe ser un número entero entre ${c.min} y ${c.max}`;
      }
      return null;
    case "numero": {
      if (typeof v !== "number" || !Number.isFinite(v) || v < (c.min ?? 0)) {
        return c.acotado
          ? `${campo} debe ser un número entre ${c.min} y ${c.max}`
          : `${campo} debe ser un número mayor o igual a ${c.min}`;
      }
      if (c.max !== undefined && v > c.max) {
        return c.acotado
          ? `${campo} debe ser un número entre ${c.min} y ${c.max}`
          : `${campo} no puede ser mayor a ${c.max}`;
      }
      if (!/^-?\d+(\.\d{1,2})?$/.test(String(v))) {
        return `${campo} admite hasta 2 decimales`;
      }
      return null;
    }
    case "fecha":
      return fechaValida(v)
        ? null
        : `${campo} debe ser una fecha válida con formato AAAA-MM-DD`;
    case "id":
      return typeof v === "number" && Number.isSafeInteger(v) && v > 0
        ? null
        : `${campo} debe ser un número entero positivo`;
    case "enum":
      return typeof v === "string" && c.valores?.includes(v)
        ? null
        : `${campo} debe ser uno de: ${c.valores?.join(", ")}`;
  }
}

/** Trim a todo string; "" en un campo nullable pasa a null; enteros de query a number. */
export function normalizar(valor: unknown, c: Campo): unknown {
  if (typeof valor !== "string") return valor;
  const t = valor.trim();
  if (t === "" && c.nullable) return null;
  if (c.query && c.tipo === "entero" && /^\d{1,9}$/.test(t)) return Number(t);
  return t;
}

export type Datos = { [campo: string]: string | number | null | undefined };

/**
 * Crea la clase DTO para `campos`. `crear`: los `requerido` son obligatorios.
 * `editar` (PATCH): todo opcional, pero un valor enviado se valida igual.
 */
export function crearDto(
  campos: Record<string, Campo>,
  modo: "crear" | "editar",
): new () => Datos {
  class Dto {}
  for (const [nombre, campo] of Object.entries(campos)) {
    Transform(({ value }) => normalizar(value, campo))(Dto.prototype, nombre);
    ValidateIf(
      (_objeto: unknown, valor: unknown) =>
        valor !== undefined || (modo === "crear" && !!campo.requerido),
    )(Dto.prototype, nombre);
    ValidateBy({
      name: "campoGesnova",
      validator: {
        validate: (valor: unknown) =>
          validarCampo(nombre, campo, valor) === null,
        defaultMessage: (args) =>
          validarCampo(nombre, campo, args?.value) ?? "Datos no válidos",
      },
    })(Dto.prototype, nombre);
  }
  return Dto as unknown as new () => Datos;
}
