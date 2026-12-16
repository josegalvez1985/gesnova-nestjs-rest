import { Campo, crearDto, fecha, lista, texto } from "../common/campos";

export const CLIENTE_CAMPOS: Record<string, Campo> = {
  nombre: texto(150, { requerido: true }),
  contacto: texto(150, { requerido: true }),
  email: texto(150, { requerido: true, email: true }),
  telefono: texto(40, { nullable: true }),
  ciudad: texto(100, { nullable: true }),
  tipo: lista(["Empresa", "Particular"]),
  estado: lista(["Activo", "Inactivo"]),
  fecha_alta: fecha(),
};

export class CrearClienteDto extends crearDto(CLIENTE_CAMPOS, "crear") {}
export class EditarClienteDto extends crearDto(CLIENTE_CAMPOS, "editar") {}
