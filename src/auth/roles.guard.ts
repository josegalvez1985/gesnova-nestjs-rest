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
export const FORBIDDEN_MESSAGE = "No tenés permiso para esta acción";

/**
 * Guard global de estado y roles (sección 1.9). Corre después de AuthGuard.
 * Orden: cambio de clave pendiente -> sin rol -> permiso del rol (@Roles).
 *
 * TODO(pendiente 1): matriz de permisos por rol sin definir. Hasta entonces los endpoints de
 * negocio (clientes, órdenes, empresa, etc.) no usan @Roles: cualquier usuario autenticado de la
 * empresa con rol asignado puede leer y escribir. Al decidirla, aplicar @Roles por controlador.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.get<boolean>(IS_PUBLIC_KEY, context.getHandler())) {
      return true;
    }

    const user = context.switchToHttp().getRequest().usuario as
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
    return true;
  }
}
