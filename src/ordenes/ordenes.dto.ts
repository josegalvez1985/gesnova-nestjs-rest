import {
  Campo,
  crearDto,
  fecha,
  idRef,
  lista,
  numero,
  texto,
  MAX_MONTO,
} from "../common/campos";

export const ORDEN_CAMPOS: Record<string, Campo> = {
  cliente_id: idRef({ requerido: true }),
  tecnico_id: idRef({ nullable: true }),
  descripcion: texto(1000, { requerido: true }),
  fecha_apertura: fecha(),
  fecha_prevista: fecha({ nullable: true }),
  prioridad: lista(["Baja", "Media", "Alta", "Urgente"]),
  estado: lista([
    "Abierta",
    "En progreso",
    "En espera",
    "Completada",
    "Cancelada",
  ]),
  monto: numero(0, MAX_MONTO),
};

export class CrearOrdenDto extends crearDto(ORDEN_CAMPOS, "crear") {}
export class EditarOrdenDto extends crearDto(ORDEN_CAMPOS, "editar") {}
