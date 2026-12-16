import { Body, Controller, Get, Patch } from "@nestjs/common";
import { EmpresaId, Roles } from "../common/decorators";
import { EditarEmpresaDto } from "./empresa.dto";
import { EmpresaService } from "./empresa.service";

@Controller("empresa")
export class EmpresaController {
  constructor(private readonly servicio: EmpresaService) {}

  @Get()
  obtener(@EmpresaId() empresaId: number) {
    return this.servicio.obtener(empresaId);
  }

  @Roles("Administrador")
  @Patch()
  actualizar(@EmpresaId() empresaId: number, @Body() dto: EditarEmpresaDto) {
    return this.servicio.actualizar(empresaId, dto);
  }
}
