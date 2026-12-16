import { Campo, crearDto, idRef, lista, numero, texto } from "../common/campos";

export const TECNICO_CAMPOS: Record<string, Campo> = {
  nombre: texto(150, { requerido: true }),
  email: texto(150, { requerido: true, email: true }),
  categoria_id: idRef({ requerido: true }),
  usuario_id: idRef({ nullable: true }),
  rendimiento: numero(0, 100, { acotado: true }),
  estado: lista(["Disponible", "En campo", "Licencia"]),
};

export class CrearTecnicoDto extends crearDto(TECNICO_CAMPOS, "crear") {}
export class EditarTecnicoDto extends crearDto(TECNICO_CAMPOS, "editar") {}
