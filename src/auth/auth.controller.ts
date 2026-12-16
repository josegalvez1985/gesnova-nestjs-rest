import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
} from "@nestjs/common";
import {
  AllowIncompleteUser,
  Public,
  UsuarioActual,
} from "../common/decorators";
import { AuthService, SessionUser } from "./auth.service";
import { CambiarClaveDto, LoginDto, RegisterDto } from "./dto/auth.dto";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post("registro")
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  // La sesión ya la validó AuthGuard; abierta también a usuarios sin rol.
  @AllowIncompleteUser()
  @Get("yo")
  profile(@UsuarioActual() usuario: SessionUser) {
    return this.authService.profileFromSession(usuario);
  }

  // Cualquier rol (incluido "Solo lectura") y usuarios sin rol pueden cambiar su clave.
  @AllowIncompleteUser()
  @Patch("clave")
  @HttpCode(HttpStatus.NO_CONTENT)
  cambiarClave(
    @UsuarioActual() usuario: SessionUser,
    @Body() dto: CambiarClaveDto,
  ) {
    return this.authService.cambiarClave(usuario, dto);
  }

  // Pública a propósito: valida su propio token y mantiene el 204 con token
  // vencido o inexistente (comportamiento previo al guard global).
  @Public()
  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Headers("x-gesnova-token") token?: string) {
    return this.authService.logout(token);
  }
}
