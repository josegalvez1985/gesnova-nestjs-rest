import { Injectable } from "@nestjs/common";
import { PoolClient } from "pg";
import { registrarBitacora } from "../common/bitacora";
import { Datos } from "../common/campos";
import { siguienteNumero } from "../common/contadores";
import { CrudConfig, CrudService, Fila } from "../common/crud.service";
import { ContextoSesion } from "../common/decorators";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class EquiposService extends CrudService {
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.equipos",
    pk: "equipo_id",
    columnas: [
      "codigo",
      "nombre",
      "cliente_id",
      "categoria_id",
      "marca",
      "modelo",
      "serie",
      "estado",
    ],
    select: `r.equipo_id AS id, r.codigo, r.nombre, r.cliente_id, c.nombre AS cliente,
             r.categoria_id, k.nombre AS categoria, r.marca, r.modelo, r.serie, r.estado, r.creado_en`,
    from: `gesnova.equipos r
           JOIN gesnova.clientes c ON c.cliente_id = r.cliente_id AND c.empresa_id = r.empresa_id
           JOIN gesnova.categorias k ON k.categoria_id = r.categoria_id`,
    orden: "r.equipo_id DESC",
    fks: {
      cliente_id: {
        tabla: "gesnova.clientes",
        pk: "cliente_id",
        mensaje: "El cliente indicado no existe",
      },
      categoria_id: {
        tabla: "gesnova.categorias",
        pk: "categoria_id",
        mensaje: "La categoría indicada no existe",
        global: true,
      },
    },
    msgEliminar:
      "No se puede eliminar el equipo porque está relacionado con otros datos.",
    msgDuplicado: "Ya existe un equipo con ese código, intentá de nuevo",
  };

  constructor(db: DatabaseService) {
    super(db);
  }

  protected async antesDeCrear(
    c: PoolClient,
    ctx: ContextoSesion,
    datos: Datos,
  ): Promise<Datos> {
    const codigo = String(await siguienteNumero(c, ctx.empresaId, "equipos"));
    return { ...datos, codigo };
  }

  protected async despuesDeCrear(
    c: PoolClient,
    ctx: ContextoSesion,
    fila: Fila,
  ) {
    await registrarBitacora(c, {
      ...ctx,
      descripcion: `creó el equipo ${fila["nombre"]} (${fila["codigo"]})`,
      tono: "primary",
    });
  }

  protected async despuesDeEliminar(
    c: PoolClient,
    ctx: ContextoSesion,
    antes: Fila,
  ) {
    await registrarBitacora(c, {
      ...ctx,
      descripcion: `eliminó el equipo ${antes["nombre"]} (${antes["codigo"]})`,
      tono: "warning",
    });
  }
}
