import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { IS_PUBLIC_KEY } from "../common/decorators";
import { AuthService } from "./auth.service";

/**
 * Guard global (APP_GUARD): toda ruta exige sesión válida salvo las marcadas
 * con @Public(). Deja el usuario de la sesión en `request.usuario`.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.get<boolean>(
      IS_PUBLIC_KEY,
      context.getHandler(),
    );
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const token = request.headers["x-gesnova-token"];
    request.usuario = await this.authService.validateSession(
      Array.isArray(token) ? token[0] : token,
    );
    return true;
  }
}
