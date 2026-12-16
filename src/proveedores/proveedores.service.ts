import { Injectable } from "@nestjs/common";
import { CrudConfig, CrudService } from "../common/crud.service";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class ProveedoresService extends CrudService {
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.proveedores",
    pk: "proveedor_id",
    columnas: [
      "nombre",
      "categoria_id",
      "contacto",
      "telefono",
      "email",
      "estado",
    ],
    select: `r.proveedor_id AS id, r.nombre, r.categoria_id, k.nombre AS rubro,
             r.contacto, r.telefono, r.email, r.estado, r.creado_en`,
    from: `gesnova.proveedores r
           JOIN gesnova.categorias k ON k.categoria_id = r.categoria_id`,
    orden: "r.proveedor_id DESC",
    fks: {
      categoria_id: {
        tabla: "gesnova.categorias",
        pk: "categoria_id",
        mensaje: "La categoría indicada no existe",
        global: true,
      },
    },
    msgEliminar:
      "No se puede eliminar el proveedor porque está relacionado con otros datos.",
  };

  constructor(db: DatabaseService) {
    super(db);
  }
}
