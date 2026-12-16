import { Injectable } from "@nestjs/common";
import { PoolClient } from "pg";
import { Datos } from "../common/campos";
import { registrarBitacora } from "../common/bitacora";
import {
  CrudConfig,
  CrudService,
  datosEmpresa,
  Fila,
} from "../common/crud.service";
import { ContextoSesion } from "../common/decorators";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class ClientesService extends CrudService {
  protected readonly cfg: CrudConfig = {
    tabla: "gesnova.clientes",
    pk: "cliente_id",
    columnas: [
      "nombre",
      "contacto",
      "email",
      "telefono",
      "ciudad",
      "tipo",
      "estado",
      "fecha_alta",
    ],
    select: `r.cliente_id AS id, r.nombre, r.contacto, r.email, r.telefono, r.ciudad,
             r.tipo, r.estado, r.fecha_alta, r.creado_en`,
    from: "gesnova.clientes r",
    orden: "r.cliente_id DESC",
    fks: {},
    msgEliminar:
      "No se puede eliminar el cliente porque tiene equipos u órdenes asociados. Pasalo a Inactivo.",
  };

  constructor(db: DatabaseService) {
    super(db);
  }

  protected async antesDeCrear(
    c: PoolClient,
    ctx: ContextoSesion,
    datos: Datos,
  ) {
    if (datos["fecha_alta"] !== undefined) return datos;
    // "Hoy" en la zona horaria de la empresa, no la del servidor.
    return { ...datos, fecha_alta: (await datosEmpresa(c, ctx.empresaId)).hoy };
  }

  protected async despuesDeCrear(
    c: PoolClient,
    ctx: ContextoSesion,
    fila: Fila,
  ) {
    await registrarBitacora(c, {
      ...ctx,
      descripcion: `creó el cliente ${fila["nombre"]}`,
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
      descripcion: `eliminó el cliente ${antes["nombre"]}`,
      tono: "warning",
    });
  }
}
