import { Injectable } from "@nestjs/common";
import { conClient } from "../common/db";
import { DatabaseService } from "../database/database.service";

// Catálogos globales (sin empresa_id): solo lectura, igual para todas las empresas.
@Injectable()
export class CatalogosService {
  constructor(private readonly db: DatabaseService) {}

  roles() {
    return conClient(this.db, async (c) => {
      const r = await c.query(
        "SELECT rol_id AS id, nombre FROM gesnova.roles ORDER BY rol_id",
      );
      return r.rows;
    });
  }

  categorias() {
    return conClient(this.db, async (c) => {
      const r = await c.query(
        "SELECT categoria_id AS id, nombre FROM gesnova.categorias ORDER BY categoria_id",
      );
      return r.rows;
    });
  }
}
