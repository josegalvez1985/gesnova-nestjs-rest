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
import { CrearTecnicoDto, EditarTecnicoDto } from "./tecnicos.dto";
import { TecnicosService } from "./tecnicos.service";

@Controller("tecnicos")
export class TecnicosController {
  constructor(private readonly servicio: TecnicosService) {}

  @Get()
  listar(@EmpresaId() empresaId: number) {
    return this.servicio.listar(empresaId);
  }

  @Get(":id")
  obtener(@EmpresaId() empresaId: number, @IdParam() id: number) {
    return this.servicio.obtener(empresaId, id);
  }

  @Post()
  crear(@Contexto() ctx: ContextoSesion, @Body() dto: CrearTecnicoDto) {
    return this.servicio.crear(ctx, dto);
  }

  @Patch(":id")
  actualizar(
    @Contexto() ctx: ContextoSesion,
    @IdParam() id: number,
    @Body() dto: EditarTecnicoDto,
  ) {
    return this.servicio.actualizar(ctx, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async eliminar(@Contexto() ctx: ContextoSesion, @IdParam() id: number) {
    await this.servicio.eliminar(ctx, id);
  }
}
