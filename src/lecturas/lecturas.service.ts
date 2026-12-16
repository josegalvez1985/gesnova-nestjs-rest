import { BadRequestException, Injectable } from "@nestjs/common";
import { PoolClient } from "pg";
import { conClient } from "../common/db";
import { datosEmpresa } from "../common/crud.service";
import { DatabaseService } from "../database/database.service";

const ESTADOS_OT = [
  "Abierta",
  "En progreso",
  "En espera",
  "Completada",
  "Cancelada",
];
const DIAS: Record<string, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "1y": 365,
};
const MAX_DIAS_CALENDARIO = 62;

const variacion = (actual: number, previo: number): number | null =>
  previo > 0 ? Math.round(((actual - previo) / previo) * 1000) / 10 : null;

const dias = (desde: string, hasta: string) =>
  (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) /
  86_400_000;

/**
 * Lecturas agregadas. Todas filtran por la empresa de la sesión (`$1` / empresa_id) y
 * toman "hoy" de la zona horaria de la empresa, no de CURRENT_DATE (UTC) ni de las vistas.
 */
@Injectable()
export class LecturasService {
  constructor(private readonly db: DatabaseService) {}

  dashboard(empresaId: number, periodo = "30d") {
    const n = DIAS[periodo];
    if (!n) throw new BadRequestException({ error: "El periodo no es válido" });
    return conClient(this.db, async (c) => {
      const { hoy } = await datosEmpresa(c, empresaId);

      const k = (
        await c.query(
          `SELECT
             (SELECT COUNT(*) FROM gesnova.clientes WHERE empresa_id = $1) AS total_clientes,
             (SELECT COUNT(*) FROM gesnova.clientes
               WHERE empresa_id = $1 AND fecha_alta <= $2::date - $3::int) AS clientes_inicio,
             (SELECT COUNT(*) FROM gesnova.ordenes_trabajo
               WHERE empresa_id = $1 AND estado IN ('Abierta', 'En progreso', 'En espera')) AS ot_pendientes,
             (SELECT COUNT(*) FROM gesnova.ordenes_trabajo
               WHERE empresa_id = $1 AND estado IN ('Abierta', 'En progreso', 'En espera')
                 AND fecha_prevista < $2::date) AS ot_atrasadas,
             (SELECT COUNT(*) FROM gesnova.mantenimientos
               WHERE empresa_id = $1 AND estado = 'Programado') AS mantenimientos_programados,
             (SELECT COUNT(*) FROM gesnova.ordenes_trabajo
               WHERE empresa_id = $1 AND estado = 'Completada'
                 AND fecha_cierre > $2::date - $3::int AND fecha_cierre <= $2::date) AS servicios,
             (SELECT COALESCE(SUM(monto), 0) FROM gesnova.ordenes_trabajo
               WHERE empresa_id = $1 AND estado = 'Completada'
                 AND fecha_cierre > $2::date - $3::int AND fecha_cierre <= $2::date) AS ingresos,
             (SELECT COUNT(*) FROM gesnova.ordenes_trabajo
               WHERE empresa_id = $1 AND estado = 'Completada'
                 AND fecha_cierre > $2::date - 2 * $3::int
                 AND fecha_cierre <= $2::date - $3::int) AS servicios_previos,
             (SELECT COALESCE(SUM(monto), 0) FROM gesnova.ordenes_trabajo
               WHERE empresa_id = $1 AND estado = 'Completada'
                 AND fecha_cierre > $2::date - 2 * $3::int
                 AND fecha_cierre <= $2::date - $3::int) AS ingresos_previos`,
          [empresaId, hoy, n],
        )
      ).rows[0];

      const mensual = await this.serieMensual(c, empresaId, hoy, 7);
      const ordenesPorEstado = await this.ordenesPorEstado(c, empresaId);

      const ultimas = await c.query(
        `SELECT r.orden_id AS id, r.numero, r.cliente, r.descripcion, r.tecnico, r.prioridad, r.estado
           FROM gesnova.v_ordenes r WHERE r.empresa_id = $1
          ORDER BY r.fecha_apertura DESC, r.orden_id DESC LIMIT 6`,
        [empresaId],
      );
      const proximos = await c.query(
        `SELECT r.mantenimiento_id AS id, r.equipo, r.cliente, r.fecha_proximo,
                CASE WHEN r.estado = 'Programado'
                          AND r.fecha_proximo < (now() AT TIME ZONE z.zona_horaria)::date
                     THEN 'Vencido' ELSE r.estado END AS estado_actual
           FROM gesnova.v_mantenimientos r
           JOIN gesnova.empresas z ON z.empresa_id = r.empresa_id
          WHERE r.empresa_id = $1 AND r.estado <> 'Realizado'
          ORDER BY r.fecha_proximo ASC, r.mantenimiento_id ASC LIMIT 5`,
        [empresaId],
      );
      const rendimiento = await c.query(
        `SELECT r.tecnico_id AS id, r.nombre, r.rendimiento
           FROM gesnova.v_tecnicos r WHERE r.empresa_id = $1
          ORDER BY r.rendimiento DESC, r.tecnico_id ASC LIMIT 6`,
        [empresaId],
      );
      const actividad = await c.query(
        `SELECT COALESCE(u.nombre, 'Sistema') AS quien, b.descripcion AS que, b.tono, b.creado_en
           FROM gesnova.bitacora b
           LEFT JOIN gesnova.usuarios u
             ON u.usuario_id = b.usuario_id AND u.empresa_id = b.empresa_id
          WHERE b.empresa_id = $1
          ORDER BY b.creado_en DESC, b.bitacora_id DESC LIMIT 5`,
        [empresaId],
      );
      const totales = (
        await c.query(
          `SELECT COUNT(*) AS total,
                  COUNT(*) FILTER (WHERE estado = 'Completada') AS completadas
             FROM gesnova.actividades WHERE empresa_id = $1`,
          [empresaId],
        )
      ).rows[0];
      const pendientes = await c.query(
        `SELECT actividad_id AS id, titulo, fecha FROM gesnova.actividades
          WHERE empresa_id = $1 AND estado <> 'Completada'
          ORDER BY fecha ASC, actividad_id ASC LIMIT 4`,
        [empresaId],
      );

      return {
        kpis: {
          total_clientes: k.total_clientes,
          ot_pendientes: k.ot_pendientes,
          ot_atrasadas: k.ot_atrasadas,
          mantenimientos_programados: k.mantenimientos_programados,
          servicios_realizados: k.servicios,
          ingresos_periodo: k.ingresos,
        },
        // % contra el período anterior de igual largo; null si no hay base. Clientes: crecimiento del total.
        variacion: {
          servicios_realizados: variacion(k.servicios, k.servicios_previos),
          ingresos_periodo: variacion(k.ingresos, k.ingresos_previos),
          total_clientes: variacion(k.total_clientes, k.clientes_inicio),
        },
        mensual,
        ordenes_por_estado: ordenesPorEstado,
        ultimas_ordenes: ultimas.rows,
        proximos_mantenimientos: proximos.rows,
        rendimiento_tecnicos: rendimiento.rows,
        actividad_reciente: actividad.rows,
        tareas: {
          total: totales.total,
          completadas: totales.completadas,
          pendientes: pendientes.rows,
        },
      };
    });
  }

  calendario(empresaId: number, desde: string, hasta: string) {
    const rango = dias(desde, hasta);
    if (rango < 0) {
      throw new BadRequestException({
        error: 'El campo "desde" no puede ser posterior a "hasta"',
      });
    }
    if (rango > MAX_DIAS_CALENDARIO) {
      throw new BadRequestException({
        error: `El rango no puede superar ${MAX_DIAS_CALENDARIO} días`,
      });
    }
    return conClient(this.db, async (c) => {
      // v_calendario no usa la fecha de hoy: el rango lo manda el cliente.
      const r = await c.query(
        `SELECT fecha, titulo, tipo FROM gesnova.v_calendario
          WHERE empresa_id = $1 AND fecha BETWEEN $2::date AND $3::date
          ORDER BY fecha ASC, tipo ASC, titulo ASC`,
        [empresaId, desde, hasta],
      );
      return r.rows;
    });
  }

  reportes(empresaId: number, meses = 12) {
    return conClient(this.db, async (c) => {
      const { hoy } = await datosEmpresa(c, empresaId);
      const k = (
        await c.query(
          `SELECT COUNT(*) AS totales,
                  COUNT(*) FILTER (WHERE estado = 'Completada') AS completadas,
                  COALESCE(SUM(monto) FILTER (WHERE estado = 'Completada'), 0) AS facturado
             FROM gesnova.ordenes_trabajo WHERE empresa_id = $1`,
          [empresaId],
        )
      ).rows[0];
      const ingresosGastos = await this.serieMensual(c, empresaId, hoy, meses);
      const ordenesPorEstado = await this.ordenesPorEstado(c, empresaId);
      const carga = await c.query(
        `SELECT r.tecnico_id AS id, r.nombre, r.ordenes_activas, r.rendimiento
           FROM gesnova.v_tecnicos r WHERE r.empresa_id = $1
          ORDER BY r.ordenes_activas DESC, r.tecnico_id ASC`,
        [empresaId],
      );
      const servicios = await c.query(
        `SELECT servicio_id AS id, nombre, precio FROM gesnova.servicios
          WHERE empresa_id = $1 AND estado = 'Activo' ORDER BY nombre ASC, servicio_id ASC`,
        [empresaId],
      );
      return {
        kpis: {
          ordenes_totales: k.totales,
          completadas: k.completadas,
          tasa_completitud:
            k.totales > 0 ? Math.round((k.completadas / k.totales) * 100) : 0,
          facturado: k.facturado,
          ticket_promedio:
            k.completadas > 0 ? Math.round(k.facturado / k.completadas) : 0,
        },
        ingresos_gastos: ingresosGastos,
        ordenes_por_estado: ordenesPorEstado,
        carga_por_tecnico: carga.rows,
        servicios_activos: servicios.rows,
      };
    });
  }

  /** Últimos `meses` meses (el actual incluido), en orden ascendente y con 0 donde no hay datos. */
  private async serieMensual(
    c: PoolClient,
    empresaId: number,
    hoy: string,
    meses: number,
  ) {
    const r = await c.query(
      `SELECT to_char(m.mes, 'YYYY-MM-DD') AS mes,
              COALESCE(v.servicios, 0) AS servicios,
              COALESCE(v.ingresos, 0) AS ingresos,
              COALESCE(v.gastos, 0) AS gastos
         FROM (SELECT (($2::date - (extract(day FROM $2::date)::int - 1))
                       - s.k * interval '1 month')::date AS mes
                 FROM generate_series(0, $3::int - 1) AS s(k)) m
         LEFT JOIN gesnova.v_resumen_mensual v ON v.empresa_id = $1 AND v.mes = m.mes
        ORDER BY m.mes ASC`,
      [empresaId, hoy, meses],
    );
    return r.rows;
  }

  /** Los 5 estados siempre, con total 0 si no hay órdenes. */
  private async ordenesPorEstado(c: PoolClient, empresaId: number) {
    const r = await c.query(
      `SELECT estado, COUNT(*) AS total FROM gesnova.ordenes_trabajo
        WHERE empresa_id = $1 GROUP BY estado`,
      [empresaId],
    );
    const totales = new Map<string, number>(
      r.rows.map((f) => [f.estado, f.total]),
    );
    return ESTADOS_OT.map((estado) => ({
      estado,
      total: totales.get(estado) ?? 0,
    }));
  }
}
