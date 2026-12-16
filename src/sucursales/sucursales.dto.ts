import { Campo, crearDto, entero, idRef, lista, texto } from "../common/campos";

export const SUCURSAL_CAMPOS: Record<string, Campo> = {
  nombre: texto(150, { requerido: true }),
  ciudad: texto(100, { requerido: true }),
  direccion: texto(250, { nullable: true }),
  responsable_id: idRef({ nullable: true }),
  empleados: entero(0, 999_999),
  estado: lista(["Activa", "En apertura", "Cerrada"]),
};

export class CrearSucursalDto extends crearDto(SUCURSAL_CAMPOS, "crear") {}
export class EditarSucursalDto extends crearDto(SUCURSAL_CAMPOS, "editar") {}
