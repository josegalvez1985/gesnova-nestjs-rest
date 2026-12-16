import { Injectable } from "@nestjs/common";
import { PoolClient } from "pg";
import { registrarBitacora } from "../common/bitacora";
import { Datos } from "../common/campos";
import { siguienteNumero } from "../common/contadores";
import { CrudConfig, CrudService, Fila } from "../common/crud.service";
import { ContextoSesion } from "../common/decorators";
import { DatabaseService } from "../database/database.service";

const STOCK_BAJO = "Stock bajo";

@Injectable()
export class ProductosService extends CrudService {
  // Escribe en gesnova.productos y lee de gesnova.v_inventario (trae alerta).
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.productos",
    pk: "producto_id",
    columnas: [
      "codigo",
      "descripcion",
      "categoria",
      "stock",
      "minimo",
      "precio",
    ],
    select: `r.producto_id AS id, r.codigo, r.descripcion, r.categoria, r.stock,
             r.minimo, r.precio, r.alerta`,
    from: "gesnova.v_inventario r",
    pkLectura: "r.producto_id",
    orden: "r.producto_id DESC",
    fks: {},
    msgEliminar:
      "No se puede eliminar el producto porque está relacionado con otros datos.",
    msgDuplicado: "Ya existe un producto con ese código, intentá de nuevo",
  };

  constructor(db: DatabaseService) {
    super(db);
  }

  protected async antesDeCrear(
    c: PoolClient,
    ctx: ContextoSesion,
    datos: Datos,
  ): Promise<Datos> {
    const codigo = String(await siguienteNumero(c, ctx.empresaId, "productos"));
    return { ...datos, codigo };
  }

  protected async despuesDeCrear(
    c: PoolClient,
    ctx: ContextoSesion,
    fila: Fila,
  ) {
    await registrarBitacora(c, {
      ...ctx,
      descripcion: `creó el producto ${fila["descripcion"]}`,
      tono: "primary",
    });
    await this.alertarStock(c, ctx, fila);
  }

  protected async despuesDeActualizar(
    c: PoolClient,
    ctx: ContextoSesion,
    antes: Fila,
    despues: Fila,
  ) {
    // Solo cuando pasa de OK a Stock bajo, para no repetir el aviso en cada edición.
    if (antes["alerta"] !== STOCK_BAJO)
      await this.alertarStock(c, ctx, despues);
  }

  private async alertarStock(c: PoolClient, ctx: ContextoSesion, fila: Fila) {
    if (fila["alerta"] !== STOCK_BAJO) return;
    await registrarBitacora(c, {
      empresaId: ctx.empresaId,
      usuarioId: null, // "Sistema"
      descripcion: `alerta: stock bajo de ${fila["descripcion"]}`,
      tono: "warning",
    });
  }
}
