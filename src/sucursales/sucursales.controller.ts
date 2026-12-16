import {
  Body,
  Controller,
  Delete,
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
} from "../common/decorators";
import { CrearSucursalDto, EditarSucursalDto } from "./sucursales.dto";
import { SucursalesService } from "./sucursales.service";

@Controller("sucursales")
export class SucursalesController {
  constructor(private readonly servicio: SucursalesService) {}

  @Get()
  listar(@EmpresaId() empresaId: number) {
    return this.servicio.listar(empresaId);
  }

  @Get(":id")
  obtener(@EmpresaId() empresaId: number, @IdParam() id: number) {
    return this.servicio.obtener(empresaId, id);
  }

  @Post()
  crear(@Contexto() ctx: ContextoSesion, @Body() dto: CrearSucursalDto) {
    return this.servicio.crear(ctx, dto);
  }

  @Patch(":id")
  actualizar(
    @Contexto() ctx: ContextoSesion,
    @IdParam() id: number,
    @Body() dto: EditarSucursalDto,
  ) {
    return this.servicio.actualizar(ctx, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async eliminar(@Contexto() ctx: ContextoSesion, @IdParam() id: number) {
    await this.servicio.eliminar(ctx, id);
  }
}
