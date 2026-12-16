import { BadRequestException, NotFoundException } from "@nestjs/common";
import { PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";
import { Datos } from "./campos";
import { ContextoSesion } from "./decorators";
import { conClient, transaccion } from "./db";

export const NO_ENCONTRADO = "No se encontró el registro";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Fila = Record<string, any>;

export type Fk = {
  tabla: string;
  pk: string;
  mensaje: string;
  /** Catálogo global (sin empresa_id): solo se valida la existencia. */
  global?: boolean;
};

export interface CrudConfig {
  /** Tabla de escritura con esquema, p. ej. "gesnova.clientes". */
  tabla: string;
  pk: string;
  /** Columnas que este servicio puede escribir (lista interna, nunca del cliente). */
  columnas: readonly string[];
  /** FROM de lectura (tabla, vista o joins); la tabla/vista principal usa el alias `r`. */
  from: string;
  /** Columnas de salida (la PK sale como `id`). */
  select: string;
  /** Expresión de la PK en la lectura (por defecto `r.<pk>`). */
  pkLectura?: string;
  orden: string;
  /** FK del body -> tabla padre; se validan contra la empresa de la sesión. */
  fks: Record<string, Fk>;
  msgEliminar: string;
  msgDuplicado?: string;
}

const noEncontrado = () => new NotFoundException({ error: NO_ENCONTRADO });

/**
 * CRUD multi-tenant. Reglas que no se saltan:
 * - `empresa_id` entra siempre por `ContextoSesion` (sesión del servidor); toda
 *   consulta lo lleva en el WHERE y el INSERT lo fija. No hay otra vía.
 * - Los nombres de columna salen de `cfg`, nunca del cliente; los valores van
 *   siempre como parámetros ($n).
 * - Un id de otra empresa es 404; una FK del body de otra empresa es 400.
 */
export abstract class CrudService {
  protected abstract readonly cfg: CrudConfig;

  constructor(protected readonly db: DatabaseService) {}

  listar(empresaId: number): Promise<Fila[]> {
    return conClient(this.db, async (c) => {
      const r = await c.query(
        `SELECT ${this.cfg.select} FROM ${this.cfg.from}
          WHERE r.empresa_id = $1 ORDER BY ${this.cfg.orden}`,
        [empresaId],
      );
      return r.rows;
    });
  }

  obtener(empresaId: number, id: number): Promise<Fila> {
    return conClient(this.db, async (c) => {
      const fila = await this.leer(c, empresaId, id);
      if (!fila) throw noEncontrado();
      return fila;
    });
  }

  crear(ctx: ContextoSesion, dto: Datos): Promise<Fila> {
    return transaccion(
      this.db,
      async (c) => {
        await this.validarFks(c, ctx.empresaId, dto);
        const datos = this.soloColumnas(
          await this.antesDeCrear(c, ctx, this.sinUndefined(dto)),
        );
        const cols = Object.keys(datos);
        const insertado = await c.query(
          `INSERT INTO ${this.cfg.tabla} (empresa_id, ${cols.join(", ")})
           VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(", ")})
           RETURNING ${this.cfg.pk} AS id`,
          [ctx.empresaId, ...cols.map((k) => datos[k])],
        );
        const fila = await this.leer(c, ctx.empresaId, insertado.rows[0].id);
        if (!fila) throw noEncontrado();
        await this.despuesDeCrear(c, ctx, fila);
        return fila;
      },
      { "23505": this.cfg.msgDuplicado },
    );
  }

  actualizar(ctx: ContextoSesion, id: number, dto: Datos): Promise<Fila> {
    const pedido = this.sinUndefined(dto);
    if (Object.keys(pedido).length === 0) {
      throw new BadRequestException({ error: "No hay campos para actualizar" });
    }
    return transaccion(
      this.db,
      async (c) => {
        const antes = await this.leer(c, ctx.empresaId, id);
        if (!antes) throw noEncontrado();
        await this.validarFks(c, ctx.empresaId, pedido);
        const datos = this.soloColumnas(
          await this.antesDeActualizar(c, ctx, antes, pedido),
        );
        const cols = Object.keys(datos);
        const r = await c.query(
          `UPDATE ${this.cfg.tabla}
              SET ${cols.map((k, i) => `${k} = $${i + 3}`).join(", ")}
            WHERE ${this.cfg.pk} = $1 AND empresa_id = $2
        RETURNING ${this.cfg.pk}`,
          [id, ctx.empresaId, ...cols.map((k) => datos[k])],
        );
        if (!r.rowCount) throw noEncontrado();
        const despues = await this.leer(c, ctx.empresaId, id);
        if (!despues) throw noEncontrado();
        await this.despuesDeActualizar(c, ctx, antes, despues);
        return despues;
      },
      { "23505": this.cfg.msgDuplicado },
    );
  }

  async eliminar(ctx: ContextoSesion, id: number): Promise<void> {
    await transaccion(
      this.db,
      async (c) => {
        const antes = await this.leer(c, ctx.empresaId, id);
        if (!antes) throw noEncontrado();
        const r = await c.query(
          `DELETE FROM ${this.cfg.tabla} WHERE ${this.cfg.pk} = $1 AND empresa_id = $2`,
          [id, ctx.empresaId],
        );
        if (!r.rowCount) throw noEncontrado();
        await this.despuesDeEliminar(c, ctx, antes);
      },
      { "23503": this.cfg.msgEliminar },
    );
  }

  // --- Ganchos: cada módulo sobrescribe solo lo que necesita. ---

  /** Completa defaults (fechas, número). Devuelve los datos a insertar. */
  protected async antesDeCrear(
    _c: PoolClient,
    _ctx: ContextoSesion,
    datos: Datos,
  ): Promise<Datos> {
    return datos;
  }
  protected async despuesDeCrear(
    _c: PoolClient,
    _ctx: ContextoSesion,
    _fila: Fila,
  ): Promise<void> {}
  protected async antesDeActualizar(
    _c: PoolClient,
    _ctx: ContextoSesion,
    _antes: Fila,
    datos: Datos,
  ): Promise<Datos> {
    return datos;
  }
  protected async despuesDeActualizar(
    _c: PoolClient,
    _ctx: ContextoSesion,
    _antes: Fila,
    _despues: Fila,
  ): Promise<void> {}
  protected async despuesDeEliminar(
    _c: PoolClient,
    _ctx: ContextoSesion,
    _antes: Fila,
  ): Promise<void> {}

  // --- Internos ---

  protected async leer(
    c: PoolClient,
    empresaId: number,
    id: number,
  ): Promise<Fila | undefined> {
    const r = await c.query(
      `SELECT ${this.cfg.select} FROM ${this.cfg.from}
        WHERE r.empresa_id = $1 AND ${this.cfg.pkLectura ?? `r.${this.cfg.pk}`} = $2`,
      [empresaId, id],
    );
    return r.rows[0];
  }

  /** 400 si una FK del body no existe en la empresa de la sesión (mismo mensaje si es de otra). */
  protected async validarFks(
    c: PoolClient,
    empresaId: number,
    datos: Datos,
  ): Promise<void> {
    for (const [campo, fk] of Object.entries(this.cfg.fks)) {
      const valor = datos[campo];
      if (valor === undefined || valor === null) continue;
      const r = fk.global
        ? await c.query(`SELECT 1 FROM ${fk.tabla} WHERE ${fk.pk} = $1`, [
            valor,
          ])
        : await c.query(
            `SELECT 1 FROM ${fk.tabla} WHERE ${fk.pk} = $1 AND empresa_id = $2`,
            [valor, empresaId],
          );
      if (!r.rows[0]) throw new BadRequestException({ error: fk.mensaje });
    }
  }

  private sinUndefined(dto: Datos): Datos {
    return Object.fromEntries(
      Object.entries(dto).filter(([, v]) => v !== undefined),
    );
  }

  /** Red de seguridad: solo columnas de la lista interna llegan al SQL. */
  private soloColumnas(datos: Datos): Datos {
    return Object.fromEntries(
      Object.entries(datos).filter(
        ([k, v]) => v !== undefined && this.cfg.columnas.includes(k),
      ),
    );
  }
}

/** Fecha de hoy y prefijo de OT de la empresa, con la zona horaria de la empresa (no la del servidor). */
export async function datosEmpresa(
  c: PoolClient,
  empresaId: number,
): Promise<{ hoy: string; prefijo_ot: string }> {
  const r = await c.query(
    `SELECT (now() AT TIME ZONE zona_horaria)::date AS hoy, prefijo_ot
       FROM gesnova.empresas WHERE empresa_id = $1`,
    [empresaId],
  );
  if (!r.rows[0]) throw noEncontrado();
  return r.rows[0];
}
