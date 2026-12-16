import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  ALLOW_INCOMPLETE_KEY,
  IS_PUBLIC_KEY,
  ROLES_KEY,
} from "../common/decorators";
import type { SessionUser } from "./auth.service";

export const NO_ROLE_MESSAGE =
  "Tu usuario todavía no tiene un rol asignado. Pedile a un administrador de tu empresa que te lo asigne.";
export const PASSWORD_CHANGE_MESSAGE =
  "Tenés que cambiar tu contraseña antes de continuar";
const ROL_SOLO_LECTURA = "Solo lectura";
export const FORBIDDEN_MESSAGE = "No tenés permiso para esta acción";

/**
 * Guard global de estado y roles (sección 1.9). Corre después de AuthGuard.
 * Orden: cambio de clave pendiente -> sin rol -> permiso del rol (@Roles).
 *
 * Luego, el rol "Solo lectura" solo puede usar GET/HEAD/OPTIONS (403 en cualquier escritura).
 * Sin @Roles, cualquier otro rol asignado pasa; hoy solo PATCH /empresa lo usa (Administrador).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.get<boolean>(IS_PUBLIC_KEY, context.getHandler())) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.usuario as
      | SessionUser
      | undefined;
    // Sin usuario no hubo autenticación: nunca se permite por defecto.
    if (!user) throw new ForbiddenException({ error: FORBIDDEN_MESSAGE });

    if (
      this.reflector.get<boolean>(ALLOW_INCOMPLETE_KEY, context.getHandler())
    ) {
      return true;
    }

    if (user.cambiar_clave) {
      throw new ForbiddenException({ error: PASSWORD_CHANGE_MESSAGE });
    }
    if (!user.rol) {
      throw new ForbiddenException({ error: NO_ROLE_MESSAGE });
    }

    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, targets);
    if (roles?.length && !roles.includes(user.rol)) {
      throw new ForbiddenException({ error: FORBIDDEN_MESSAGE });
    }

    const metodo = String(request.method ?? "").toUpperCase();
    if (
      user.rol === ROL_SOLO_LECTURA &&
      !["GET", "HEAD", "OPTIONS"].includes(metodo)
    ) {
      throw new ForbiddenException({ error: FORBIDDEN_MESSAGE });
    }
    return true;
  }
}
