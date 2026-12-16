import { Injectable } from "@nestjs/common";
import { CrudConfig, CrudService } from "../common/crud.service";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class ActividadesService extends CrudService {
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.actividades",
    pk: "actividad_id",
    columnas: ["titulo", "tecnico_id", "tipo", "fecha", "estado"],
    select: `r.actividad_id AS id, r.titulo, r.tipo, r.tecnico_id, t.nombre AS responsable,
             r.fecha, r.estado, r.creado_en`,
    from: `gesnova.actividades r
           JOIN gesnova.tecnicos t ON t.tecnico_id = r.tecnico_id AND t.empresa_id = r.empresa_id`,
    orden: "r.fecha DESC, r.actividad_id DESC",
    fks: {
      tecnico_id: {
        tabla: "gesnova.tecnicos",
        pk: "tecnico_id",
        mensaje: "El técnico indicado no existe",
      },
    },
    msgEliminar:
      "No se puede eliminar la actividad porque está relacionada con otros datos.",
  };

  constructor(db: DatabaseService) {
    super(db);
  }
}
