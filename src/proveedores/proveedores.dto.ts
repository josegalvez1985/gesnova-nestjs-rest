import { Campo, crearDto, idRef, lista, texto } from "../common/campos";

export const PROVEEDOR_CAMPOS: Record<string, Campo> = {
  nombre: texto(150, { requerido: true }),
  categoria_id: idRef({ requerido: true }),
  contacto: texto(150, { nullable: true }),
  telefono: texto(40, { nullable: true }),
  email: texto(150, { nullable: true, email: true }),
  estado: lista(["Activo", "Inactivo"]),
};

export class CrearProveedorDto extends crearDto(PROVEEDOR_CAMPOS, "crear") {}
export class EditarProveedorDto extends crearDto(PROVEEDOR_CAMPOS, "editar") {}
