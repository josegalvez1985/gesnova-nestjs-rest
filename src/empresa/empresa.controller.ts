import { Body, Controller, Get, Patch } from "@nestjs/common";
import { EmpresaId } from "../common/decorators";
import { EditarEmpresaDto } from "./empresa.dto";
import { EmpresaService } from "./empresa.service";

@Controller("empresa")
export class EmpresaController {
  constructor(private readonly servicio: EmpresaService) {}

  @Get()
  obtener(@EmpresaId() empresaId: number) {
    return this.servicio.obtener(empresaId);
  }

  // TODO(pendiente 1): solo Administrador cuando se defina la matriz de permisos.
  @Patch()
  actualizar(@EmpresaId() empresaId: number, @Body() dto: EditarEmpresaDto) {
    return this.servicio.actualizar(empresaId, dto);
  }
}
