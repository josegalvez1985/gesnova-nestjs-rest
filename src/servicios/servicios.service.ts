import { Injectable } from "@nestjs/common";
import { CrudConfig, CrudService } from "../common/crud.service";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class ServiciosService extends CrudService {
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.servicios",
    pk: "servicio_id",
    columnas: [
      "nombre",
      "descripcion",
      "categoria_id",
      "duracion",
      "precio",
      "estado",
    ],
    select: `r.servicio_id AS id, r.nombre, r.descripcion, r.categoria_id,
             k.nombre AS categoria, r.duracion, r.precio, r.estado, r.creado_en`,
    from: `gesnova.servicios r
           JOIN gesnova.categorias k ON k.categoria_id = r.categoria_id`,
    orden: "r.servicio_id DESC",
    fks: {
      categoria_id: {
        tabla: "gesnova.categorias",
        pk: "categoria_id",
        mensaje: "La categoría indicada no existe",
        global: true,
      },
    },
    msgEliminar:
      "No se puede eliminar el servicio porque está relacionado con otros datos.",
  };

  constructor(db: DatabaseService) {
    super(db);
  }
}
