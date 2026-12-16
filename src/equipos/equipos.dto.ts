import { Campo, crearDto, idRef, lista, texto } from "../common/campos";

export const EQUIPO_CAMPOS: Record<string, Campo> = {
  codigo: texto(30, { requerido: true }),
  nombre: texto(150, { requerido: true }),
  cliente_id: idRef({ requerido: true }),
  categoria_id: idRef({ requerido: true }),
  marca: texto(80, { nullable: true }),
  modelo: texto(80, { nullable: true }),
  serie: texto(80, { nullable: true }),
  estado: lista(["Operativo", "En mantenimiento", "Fuera de servicio"]),
};

export class CrearEquipoDto extends crearDto(EQUIPO_CAMPOS, "crear") {}
export class EditarEquipoDto extends crearDto(EQUIPO_CAMPOS, "editar") {}
