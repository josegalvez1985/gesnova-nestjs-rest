import { Injectable } from "@nestjs/common";
import { CrudConfig, CrudService } from "../common/crud.service";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class SucursalesService extends CrudService {
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.sucursales",
    pk: "sucursal_id",
    columnas: [
      "nombre",
      "ciudad",
      "direccion",
      "responsable_id",
      "empleados",
      "estado",
    ],
    select: `r.sucursal_id AS id, r.nombre, r.ciudad, r.direccion, r.responsable_id,
             u.nombre AS responsable, r.empleados, r.estado, r.creado_en`,
    from: `gesnova.sucursales r
           LEFT JOIN gesnova.usuarios u
             ON u.usuario_id = r.responsable_id AND u.empresa_id = r.empresa_id`,
    orden: "r.sucursal_id DESC",
    fks: {
      responsable_id: {
        tabla: "gesnova.usuarios",
        pk: "usuario_id",
        mensaje: "El responsable indicado no existe",
      },
    },
    msgEliminar:
      "No se puede eliminar la sucursal porque está relacionada con otros datos.",
  };

  constructor(db: DatabaseService) {
    super(db);
  }
}
