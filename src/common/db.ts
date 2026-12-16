import { Logger } from "@nestjs/common";
import { PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";
import { translatePgError } from "./pg-errors";

const logger = new Logger("Transaccion");

/** Presta un cliente del pool para lecturas y siempre lo libera. */
export async function conClient<T>(
  db: DatabaseService,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await db.getClient();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

/**
 * BEGIN / COMMIT con ROLLBACK ante cualquier error. Un error de pg se traduce
 * a 409/400 en español; `mensajes` permite un texto propio por código
 * (p. ej. `{ "23503": "No se puede eliminar el cliente ..." }`).
 */
export async function transaccion<T>(
  db: DatabaseService,
  fn: (client: PoolClient) => Promise<T>,
  mensajes: Parameters<typeof translatePgError>[1] = {},
): Promise<T> {
  const client = await db.getClient();
  try {
    await client.query("BEGIN");
    const resultado = await fn(client);
    await client.query("COMMIT");
    return resultado;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      logger.error("No se pudo revertir la transacción", rollbackError);
    }
    throw translatePgError(error, mensajes) ?? error;
  } finally {
    client.release();
  }
}
