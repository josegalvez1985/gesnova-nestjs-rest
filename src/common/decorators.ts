import {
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
