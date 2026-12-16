import { Injectable } from "@nestjs/common";
import { PoolClient } from "pg";
import { registrarBitacora } from "../common/bitacora";
import { CrudConfig, CrudService, Fila } from "../common/crud.service";
import { ContextoSesion } from "../common/decorators";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class MantenimientosService extends CrudService {
  // Escribe en gesnova.mantenimientos y lee de gesnova.v_mantenimientos. La vista calcula
  // estado_actual con CURRENT_DATE (UTC): acá se recalcula con la zona de la empresa.
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.mantenimientos",
    pk: "mantenimiento_id",
    columnas: [
      "equipo_id",
      "tecnico_id",
      "frecuencia",
      "fecha_proximo",
      "fecha_ultimo",
      "estado",
    ],
    select: `r.mantenimiento_id AS id, r.equipo_id, r.equipo, r.cliente_id, r.cliente,
             r.tecnico_id, r.tecnico, r.frecuencia, r.fecha_proximo, r.fecha_ultimo, r.estado,
             CASE WHEN r.estado = 'Programado'
                       AND r.fecha_proximo < (now() AT TIME ZONE z.zona_horaria)::date
                  THEN 'Vencido' ELSE r.estado END AS estado_actual`,
    from: `gesnova.v_mantenimientos r
           JOIN gesnova.empresas z ON z.empresa_id = r.empresa_id`,
    pkLectura: "r.mantenimiento_id",
    orden: "r.fecha_proximo ASC, r.mantenimiento_id ASC",
    fks: {
      equipo_id: {
        tabla: "gesnova.equipos",
        pk: "equipo_id",
        mensaje: "El equipo indicado no existe",
      },
      tecnico_id: {
        tabla: "gesnova.tecnicos",
        pk: "tecnico_id",
        mensaje: "El técnico indicado no existe",
      },
    },
    msgEliminar:
      "No se puede eliminar el mantenimiento porque está relacionado con otros datos.",
  };

  constructor(db: DatabaseService) {
    super(db);
  }

  protected async despuesDeActualizar(
    c: PoolClient,
    ctx: ContextoSesion,
    antes: Fila,
    despues: Fila,
  ) {
    if (antes["fecha_proximo"] !== despues["fecha_proximo"]) {
      await registrarBitacora(c, {
        ...ctx,
        descripcion: `reprogramó el mantenimiento ${despues["equipo"]}`,
        tono: "teal",
      });
    }
  }
}
