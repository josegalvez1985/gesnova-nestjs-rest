import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PoolClient } from "pg";
import { Datos } from "../common/campos";
import { conClient, transaccion } from "../common/db";
import { Fila, NO_ENCONTRADO } from "../common/crud.service";
import { DatabaseService } from "../database/database.service";
import { EMPRESA_CAMPOS } from "./empresa.dto";

const SELECT = `empresa_id AS id, nombre_comercial, razon_social, ruc, telefono, email,
                direccion, moneda, zona_horaria, prefijo_ot, dias_alerta, creado_en`;

@Injectable()
export class EmpresaService {
  constructor(private readonly db: DatabaseService) {}

  obtener(empresaId: number): Promise<Fila> {
    return conClient(this.db, (c) => this.leer(c, empresaId));
  }

  actualizar(empresaId: number, dto: Datos): Promise<Fila> {
    const datos = Object.entries(dto).filter(
      ([k, v]) => v !== undefined && Object.hasOwn(EMPRESA_CAMPOS, k),
    );
    if (datos.length === 0) {
      throw new BadRequestException({ error: "No hay campos para actualizar" });
    }
    return transaccion(
      this.db,
      async (c) => {
        // La empresa sale de la sesión; no hay :id en la ruta.
        const r = await c.query(
          `UPDATE gesnova.empresas
              SET ${datos.map(([k], i) => `${k} = $${i + 2}`).join(", ")}
            WHERE empresa_id = $1`,
          [empresaId, ...datos.map(([, v]) => v)],
        );
        if (!r.rowCount) throw new NotFoundException({ error: NO_ENCONTRADO });
        return this.leer(c, empresaId);
      },
      { "23505": "Ya existe una empresa con ese RUC" },
    );
  }

  private async leer(c: PoolClient, empresaId: number): Promise<Fila> {
    const r = await c.query(
      `SELECT ${SELECT} FROM gesnova.empresas WHERE empresa_id = $1`,
      [empresaId],
    );
    if (!r.rows[0]) throw new NotFoundException({ error: NO_ENCONTRADO });
    return r.rows[0];
  }
}
