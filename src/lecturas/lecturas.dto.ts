import { crearDto, entero, fecha, lista } from "../common/campos";

export const PERIODOS = ["7d", "30d", "90d", "1y"] as const;

export class DashboardQueryDto extends crearDto(
  { periodo: lista(PERIODOS) },
  "editar",
) {}

export class CalendarioQueryDto extends crearDto(
  { desde: fecha({ requerido: true }), hasta: fecha({ requerido: true }) },
  "crear",
) {}

export class ReportesQueryDto extends crearDto(
  { meses: entero(1, 24, { query: true }) },
  "editar",
) {}
