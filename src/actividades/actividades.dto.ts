import { Campo, crearDto, fecha, idRef, lista, texto } from "../common/campos";

export const ACTIVIDAD_CAMPOS: Record<string, Campo> = {
  titulo: texto(200, { requerido: true }),
  tecnico_id: idRef({ requerido: true }),
  tipo: lista(["Visita", "Llamada", "Administrativo", "Reunión"]),
  fecha: fecha({ requerido: true }),
  estado: lista(["Pendiente", "En curso", "Completada"]),
};

export class CrearActividadDto extends crearDto(ACTIVIDAD_CAMPOS, "crear") {}
export class EditarActividadDto extends crearDto(ACTIVIDAD_CAMPOS, "editar") {}
