import {
  Campo,
  crearDto,
  idRef,
  lista,
  numero,
  texto,
  MAX_MONTO,
} from "../common/campos";

export const SERVICIO_CAMPOS: Record<string, Campo> = {
  nombre: texto(150, { requerido: true }),
  descripcion: texto(1000, { nullable: true }),
  categoria_id: idRef({ requerido: true }),
  duracion: texto(30, { nullable: true }),
  precio: numero(0, MAX_MONTO, { requerido: true }),
  estado: lista(["Activo", "Inactivo"]),
};

export class CrearServicioDto extends crearDto(SERVICIO_CAMPOS, "crear") {}
export class EditarServicioDto extends crearDto(SERVICIO_CAMPOS, "editar") {}
