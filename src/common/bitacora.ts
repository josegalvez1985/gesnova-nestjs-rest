import { PoolClient } from "pg";

export const BITACORA_TONOS = ["success", "primary", "warning", "teal"] as const;
export type BitacoraTono = (typeof BITACORA_TONOS)[number];

/**
 * Inserta una fila en gesnova.bitacora con el PoolClient de la transacción
 * en curso, para que se confirme o revierta junto con el cambio.
 * `usuarioId` null = "Sistema". La descripción va sin el nombre del usuario
 * y sin datos sensibles; se recorta a 300 caracteres.
 */
export async function registrarBitacora(
  client: PoolClient,
  datos: {
    empresaId: number;
    usuarioId: number | null;
    descripcion: string;
    tono: BitacoraTono;
  },
): Promise<void> {
  if (!BITACORA_TONOS.includes(datos.tono)) {
    throw new Error(`Tono de bitácora no válido: ${datos.tono}`);
  }
  await client.query(
    `INSERT INTO gesnova.bitacora (empresa_id, usuario_id, descripcion, tono)
     VALUES ($1, $2, $3, $4)`,
    [datos.empresaId, datos.usuarioId, datos.descripcion.slice(0, 300), datos.tono],
  );
}
