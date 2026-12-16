import { Controller, Get, Query } from "@nestjs/common";
import { EmpresaId } from "../common/decorators";
import {
  CalendarioQueryDto,
  DashboardQueryDto,
  ReportesQueryDto,
} from "./lecturas.dto";
import { LecturasService } from "./lecturas.service";

@Controller()
export class LecturasController {
  constructor(private readonly servicio: LecturasService) {}

  @Get("dashboard")
  dashboard(@EmpresaId() empresaId: number, @Query() q: DashboardQueryDto) {
    return this.servicio.dashboard(empresaId, q.periodo as string | undefined);
  }

  @Get("calendario")
  calendario(@EmpresaId() empresaId: number, @Query() q: CalendarioQueryDto) {
    return this.servicio.calendario(
      empresaId,
      q.desde as string,
      q.hasta as string,
    );
  }

  @Get("reportes")
  reportes(@EmpresaId() empresaId: number, @Query() q: ReportesQueryDto) {
    return this.servicio.reportes(empresaId, q.meses as number | undefined);
  }
}
