import { PoolClient } from "pg";

export type EntidadContador = "ordenes" | "productos" | "equipos";

/**
 * Siguiente número correlativo por empresa y entidad. Debe correr dentro de la
 * transacción del INSERT: el UPSERT bloquea la fila del contador hasta el COMMIT,
 * así que las altas concurrentes se serializan y un ROLLBACK no consume número.
 */
export async function siguienteNumero(
  c: PoolClient,
  empresaId: number,
  entidad: EntidadContador,
): Promise<number> {
  const r = await c.query(
    `INSERT INTO gesnova.contadores (empresa_id, entidad, ultimo)
     VALUES ($1, $2, 1)
     ON CONFLICT (empresa_id, entidad)
     DO UPDATE SET ultimo = gesnova.contadores.ultimo + 1
     RETURNING ultimo`,
    [empresaId, entidad],
  );
  return Number(r.rows[0].ultimo);
}
