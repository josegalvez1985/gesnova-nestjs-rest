import { BadRequestException, Injectable } from "@nestjs/common";
import { PoolClient } from "pg";
import { registrarBitacora } from "../common/bitacora";
import { Datos } from "../common/campos";
import {
  CrudConfig,
  CrudService,
  datosEmpresa,
  Fila,
} from "../common/crud.service";
import { ContextoSesion } from "../common/decorators";
import { DatabaseService } from "../database/database.service";

export const FECHA_PREVISTA_MENSAJE =
  "La fecha prevista no puede ser anterior a la apertura";

@Injectable()
export class OrdenesService extends CrudService {
  // Escribe en gesnova.ordenes_trabajo y lee de gesnova.v_ordenes (trae cliente y tecnico).
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.ordenes_trabajo",
    pk: "orden_id",
    // `numero` y `fecha_cierre` las pone el servidor: no están en el DTO.
    columnas: [
      "numero",
      "cliente_id",
      "tecnico_id",
      "descripcion",
      "fecha_apertura",
      "fecha_prevista",
      "fecha_cierre",
      "prioridad",
      "estado",
      "monto",
    ],
    select: `r.orden_id AS id, r.numero, r.cliente_id, r.cliente, r.tecnico_id, r.tecnico,
             r.descripcion, r.fecha_apertura, r.fecha_prevista, r.fecha_cierre,
             r.prioridad, r.estado, r.monto`,
    from: "gesnova.v_ordenes r",
    pkLectura: "r.orden_id",
    orden: "r.fecha_apertura DESC, r.orden_id DESC",
    fks: {
      cliente_id: {
        tabla: "gesnova.clientes",
        pk: "cliente_id",
        mensaje: "El cliente indicado no existe",
      },
      tecnico_id: {
        tabla: "gesnova.tecnicos",
        pk: "tecnico_id",
        mensaje: "El técnico indicado no existe",
      },
    },
    msgEliminar:
      "No se puede eliminar la orden porque está relacionada con otros datos.",
    msgDuplicado: "Ya existe una orden con ese número, intentá de nuevo",
  };

  constructor(db: DatabaseService) {
    super(db);
  }

  protected async antesDeCrear(
    c: PoolClient,
    ctx: ContextoSesion,
    datos: Datos,
  ): Promise<Datos> {
    const { hoy, prefijo_ot } = await datosEmpresa(c, ctx.empresaId);
    const apertura = (datos["fecha_apertura"] as string | undefined) ?? hoy;
    const prevista = datos["fecha_prevista"] as string | null | undefined;
    if (prevista && prevista < apertura) {
      throw new BadRequestException({ error: FECHA_PREVISTA_MENSAJE });
    }

    // Número correlativo por empresa, sin cambio de esquema: un lock por empresa
    // hasta el COMMIT serializa las altas y MAX+1 se calcula con el lock tomado.
    // Si la transacción falla, no se consume número.
    await c.query(
      "SELECT pg_advisory_xact_lock(hashtextextended('gesnova:ordenes:' || $1::text, 0))",
      [ctx.empresaId],
    );
    const max = await c.query(
      `SELECT COALESCE(MAX(substring(numero from '(\\d{1,15})$')::bigint), 0) AS ultimo
         FROM gesnova.ordenes_trabajo WHERE empresa_id = $1`,
      [ctx.empresaId],
    );
    const numero = `${prefijo_ot}${Number(max.rows[0].ultimo) + 1}`;

    const salida: Datos = { ...datos, numero, fecha_apertura: apertura };
    // El trigger usa CURRENT_DATE (UTC): la fecha de cierre se fija acá con la zona de la empresa.
    if (datos["estado"] === "Completada") salida["fecha_cierre"] = hoy;
    return salida;
  }

  protected async antesDeActualizar(
    c: PoolClient,
    ctx: ContextoSesion,
    antes: Fila,
    datos: Datos,
  ): Promise<Datos> {
    if (
      datos["fecha_apertura"] !== undefined ||
      datos["fecha_prevista"] !== undefined
    ) {
      const apertura = (datos["fecha_apertura"] ?? antes["fecha_apertura"]) as
        string | null;
      const prevista = (
        datos["fecha_prevista"] !== undefined
          ? datos["fecha_prevista"]
          : antes["fecha_prevista"]
      ) as string | null;
      if (apertura && prevista && prevista < apertura) {
        throw new BadRequestException({ error: FECHA_PREVISTA_MENSAJE });
      }
    }

    const salida: Datos = { ...datos };
    if (datos["estado"] === "Completada") {
      // Si ya estaba completada se conserva su fecha de cierre; si no, hoy en la zona de la empresa.
      salida["fecha_cierre"] =
        antes["estado"] === "Completada" && antes["fecha_cierre"]
          ? antes["fecha_cierre"]
          : (await datosEmpresa(c, ctx.empresaId)).hoy;
    }
    // Con otro estado el trigger trg_ot_fecha_cierre deja fecha_cierre en NULL.
    return salida;
  }

  protected async despuesDeCrear(
    c: PoolClient,
    ctx: ContextoSesion,
    fila: Fila,
  ) {
    await registrarBitacora(c, {
      ...ctx,
      descripcion: `creó la orden ${fila["numero"]}`,
      tono: "primary",
    });
  }

  protected async despuesDeActualizar(
    c: PoolClient,
    ctx: ContextoSesion,
    antes: Fila,
    despues: Fila,
  ) {
    if (
      antes["estado"] !== "Completada" &&
      despues["estado"] === "Completada"
    ) {
      await registrarBitacora(c, {
        ...ctx,
        descripcion: `completó la orden ${despues["numero"]}`,
        tono: "success",
      });
    }
  }

  protected async despuesDeEliminar(
    c: PoolClient,
    ctx: ContextoSesion,
    antes: Fila,
  ) {
    await registrarBitacora(c, {
      ...ctx,
      descripcion: `eliminó la orden ${antes["numero"]}`,
      tono: "warning",
    });
  }
}
