import { Campo, crearDto, fecha, idRef, lista } from "../common/campos";

export const MANTENIMIENTO_CAMPOS: Record<string, Campo> = {
  equipo_id: idRef({ requerido: true }),
  tecnico_id: idRef({ nullable: true }),
  frecuencia: lista(["Mensual", "Trimestral", "Semestral", "Anual"]),
  fecha_proximo: fecha({ requerido: true }),
  fecha_ultimo: fecha({ nullable: true }),
  estado: lista(["Programado", "Vencido", "Realizado"]),
};

export class CrearMantenimientoDto extends crearDto(
  MANTENIMIENTO_CAMPOS,
  "crear",
) {}
export class EditarMantenimientoDto extends crearDto(
  MANTENIMIENTO_CAMPOS,
  "editar",
) {}
