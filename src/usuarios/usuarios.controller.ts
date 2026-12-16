import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
} from "@nestjs/common";
import {
  Contexto,
  ContextoSesion,
  EmpresaId,
  IdParam,
  Roles,
} from "../common/decorators";
import {
  CrearUsuarioDto,
  EditarUsuarioDto,
  RestablecerClaveDto,
} from "./usuarios.dto";
import { UsuariosService } from "./usuarios.service";

@Roles("Administrador")
@Controller("usuarios")
export class UsuariosController {
  constructor(private readonly servicio: UsuariosService) {}

  @Get()
  listar(@EmpresaId() empresaId: number) {
    return this.servicio.listar(empresaId);
  }

  @Get(":id")
  obtener(@EmpresaId() empresaId: number, @IdParam() id: number) {
    return this.servicio.obtener(empresaId, id);
  }

  @Post()
  crear(@Contexto() ctx: ContextoSesion, @Body() dto: CrearUsuarioDto) {
    return this.servicio.crear(ctx, dto);
  }

  @Patch(":id")
  actualizar(
    @Contexto() ctx: ContextoSesion,
    @IdParam() id: number,
    @Body() dto: EditarUsuarioDto,
  ) {
    return this.servicio.actualizar(ctx, id, dto);
  }

  @Post(":id/restablecer-clave")
  @HttpCode(HttpStatus.NO_CONTENT)
  restablecerClave(
    @Contexto() ctx: ContextoSesion,
    @IdParam() id: number,
    @Body() dto: RestablecerClaveDto,
  ) {
    return this.servicio.restablecerClave(ctx, id, dto);
  }
}
