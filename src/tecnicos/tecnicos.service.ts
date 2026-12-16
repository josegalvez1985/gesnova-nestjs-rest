import { Injectable } from "@nestjs/common";
import { CrudConfig, CrudService } from "../common/crud.service";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class TecnicosService extends CrudService {
  // Escribe en gesnova.tecnicos y lee de gesnova.v_tecnicos (trae ordenes_activas).
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.tecnicos",
    pk: "tecnico_id",
    columnas: [
      "nombre",
      "email",
      "categoria_id",
      "usuario_id",
      "rendimiento",
      "estado",
    ],
    select: `r.tecnico_id AS id, r.usuario_id, r.nombre, r.categoria_id, r.especialidad,
             r.email, r.rendimiento, r.estado, r.ordenes_activas`,
    from: "gesnova.v_tecnicos r",
    pkLectura: "r.tecnico_id",
    orden: "r.tecnico_id DESC",
    fks: {
      categoria_id: {
        tabla: "gesnova.categorias",
        pk: "categoria_id",
        mensaje: "La categoría indicada no existe",
        global: true,
      },
      usuario_id: {
        tabla: "gesnova.usuarios",
        pk: "usuario_id",
        mensaje: "El usuario indicado no existe",
      },
    },
    msgEliminar:
      "No se puede eliminar el técnico porque tiene actividades asignadas. Pasalo a Licencia o reasigná las actividades.",
    msgDuplicado: "Ese usuario ya está vinculado a otro técnico",
  };

  constructor(db: DatabaseService) {
    super(db);
  }
}
