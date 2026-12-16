import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import type { SessionUser } from "../auth/auth.service";

export const IS_PUBLIC_KEY = "gesnova:public";
export const ROLES_KEY = "gesnova:roles";
export const ALLOW_INCOMPLETE_KEY = "gesnova:allow-incomplete";

/** Ruta sin autenticación (solo método, no clase). Toda ruta que no la lleve exige X-Gesnova-Token. */
export const Public = (): MethodDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/** Roles permitidos (nombre exacto en gesnova.roles). Sin @Roles, cualquier rol. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Ruta abierta a usuarios sin rol o con cambio de clave pendiente
 * (solo /auth/yo, /auth/logout y /auth/cambiar-clave, sección 1.9).
 */
export const AllowIncompleteUser = (): MethodDecorator =>
  SetMetadata(ALLOW_INCOMPLETE_KEY, true);

/** Usuario de la sesión que dejó el guard en la petición. */
export const UsuarioActual = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionUser =>
    ctx.switchToHttp().getRequest().usuario,
);

/** empresa_id de la sesión. Es la única fuente válida de empresa. */
export const EmpresaId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number =>
    ctx.switchToHttp().getRequest().usuario.empresa_id,
);

/** Empresa y usuario de la sesión, para las escrituras y la bitácora. */
export type ContextoSesion = {
  empresaId: number;
  usuarioId: number;
  sesionId: number;
};

export const Contexto = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ContextoSesion => {
    const usuario = ctx.switchToHttp().getRequest().usuario;
    return {
      empresaId: usuario.empresa_id,
      usuarioId: usuario.usuario_id,
      sesionId: usuario.sesion_id,
    };
  },
);

/**
 * `:id` de la ruta como entero positivo; si no lo es, 400 `El id no es válido`.
 * Lee `request.params.id` directo (no es un @Param) para que el ValidationPipe
 * global no lo convierta antes con `+value`.
 */
export const IdParam = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number => {
    const raw = ctx.switchToHttp().getRequest().params?.id;
    const id =
      typeof raw === "string" && /^[1-9]\d{0,15}$/.test(raw)
        ? Number(raw)
        : NaN;
    if (!Number.isSafeInteger(id)) {
      throw new BadRequestException({ error: "El id no es válido" });
    }
    return id;
  },
);
