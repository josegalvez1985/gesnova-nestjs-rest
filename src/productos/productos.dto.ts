import {
  Campo,
  crearDto,
  lista,
  numero,
  texto,
  MAX_CANTIDAD,
  MAX_MONTO,
} from "../common/campos";

export const PRODUCTO_CAMPOS: Record<string, Campo> = {
  codigo: texto(30, { requerido: true }),
  descripcion: texto(250, { requerido: true }),
  categoria: lista(["Repuestos", "Insumos", "Herramientas"]),
  stock: numero(0, MAX_CANTIDAD, { requerido: true }),
  minimo: numero(0, MAX_CANTIDAD),
  precio: numero(0, MAX_MONTO, { requerido: true }),
};

export class CrearProductoDto extends crearDto(PRODUCTO_CAMPOS, "crear") {}
export class EditarProductoDto extends crearDto(PRODUCTO_CAMPOS, "editar") {}
