import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { PoolClient } from "pg";
import { registrarBitacora } from "../common/bitacora";
import { ContextoSesion } from "../common/decorators";
import { conClient, transaccion } from "../common/db";
import { Fila, NO_ENCONTRADO } from "../common/crud.service";
import { DatabaseService } from "../database/database.service";
import {
  CrearUsuarioDto,
  EditarUsuarioDto,
  RestablecerClaveDto,
} from "./usuarios.dto";

const DUPLICADO = "El usuario o el email ya está en uso";
const MENSAJES_PG = { "23505": DUPLICADO };

// Lista blanca de salida: nunca hashes, contadores ni bloqueo.
const SELECT = `u.usuario_id AS id, u.nombre, u.username, u.email, u.rol_id,
                r.nombre AS rol, u.estado, u.ultimo_acceso, u.creado_en
           FROM gesnova.usuarios u
           JOIN gesnova.roles r ON r.rol_id = u.rol_id`;

// Nombres de columna fijos (nunca vienen del cliente).
const CAMPOS_EDITABLES = ["nombre", "username", "email", "rol_id", "estado"] as const;

@Injectable()
export class UsuariosService {
  constructor(private readonly db: DatabaseService) {}

  listar(empresaId: number): Promise<Fila[]> {
    return conClient(this.db, async (c) => {
      const r = await c.query(
        `SELECT ${SELECT} WHERE u.empresa_id = $1 ORDER BY u.nombre, u.usuario_id`,
        [empresaId],
      );
      return r.rows;
    });
  }

  obtener(empresaId: number, id: number): Promise<Fila> {
    return conClient(this.db, (c) => this.leer(c, empresaId, id));
  }

  async crear(ctx: ContextoSesion, dto: CrearUsuarioDto): Promise<Fila> {
    const hash = await bcrypt.hash(dto.clave, 12);
    return transaccion(
      this.db,
      async (c) => {
        await this.exigirRol(c, dto.rol_id);
        await this.exigirLibre(c, dto.username, dto.email);
        const r = await c.query(
          `INSERT INTO gesnova.usuarios
             (empresa_id, rol_id, nombre, username, email, password_hash, estado)
           VALUES ($1, $2, $3, $4, $5, $6, 'Activo')
           RETURNING usuario_id`,
          [ctx.empresaId, dto.rol_id, dto.nombre, dto.username, dto.email, hash],
        );
        await registrarBitacora(c, {
          empresaId: ctx.empresaId,
          usuarioId: ctx.usuarioId,
          descripcion: `Usuario creado: ${dto.username}`,
          tono: "success",
        });
        return this.leer(c, ctx.empresaId, r.rows[0].usuario_id);
      },
      MENSAJES_PG,
    );
  }

  async actualizar(
    ctx: ContextoSesion,
    id: number,
    dto: EditarUsuarioDto,
  ): Promise<Fila> {
    const datos = CAMPOS_EDITABLES.filter((k) => dto[k] !== undefined);
    if (datos.length === 0) {
      throw new BadRequestException({ error: "No hay campos para actualizar" });
    }
    const propio = id === ctx.usuarioId;
    if (propio && dto.estado === "Suspendido") {
      throw new ConflictException({
        error: "No podés suspender tu propio usuario",
      });
    }

    return transaccion(
      this.db,
      async (c) => {
        const actual = (
          await c.query(
            `SELECT rol_id, estado FROM gesnova.usuarios
              WHERE usuario_id = $1 AND empresa_id = $2 FOR UPDATE`,
            [id, ctx.empresaId],
          )
        ).rows[0];
        if (!actual) throw new NotFoundException({ error: NO_ENCONTRADO });

        if (propio && dto.rol_id !== undefined && dto.rol_id !== Number(actual.rol_id)) {
          throw new ConflictException({ error: "No podés cambiar tu propio rol" });
        }
        if (dto.rol_id !== undefined) await this.exigirRol(c, dto.rol_id);
        if (dto.username !== undefined || dto.email !== undefined) {
          await this.exigirLibre(c, dto.username, dto.email, id);
        }

        const suspende = dto.estado === "Suspendido" && actual.estado !== "Suspendido";
        const reactiva = dto.estado === "Activo" && actual.estado === "Suspendido";
        const sets = datos.map((k, i) => `${k} = $${i + 3}`);
        if (reactiva) sets.push("intentos_fallidos = 0", "bloqueado_hasta = NULL");
        const r = await c.query(
          `UPDATE gesnova.usuarios SET ${sets.join(", ")}
            WHERE usuario_id = $1 AND empresa_id = $2
        RETURNING username`,
          [id, ctx.empresaId, ...datos.map((k) => dto[k])],
        );
        if (suspende) {
          await c.query("DELETE FROM gesnova.sesiones WHERE usuario_id = $1", [id]);
        }

        const username = r.rows[0].username as string;
        const bitacora = (descripcion: string) =>
          registrarBitacora(c, {
            empresaId: ctx.empresaId,
            usuarioId: ctx.usuarioId,
            descripcion,
            tono: suspende ? "warning" : "primary",
          });
        if (suspende) await bitacora(`Usuario suspendido: ${username}`);
        if (reactiva) await bitacora(`Usuario reactivado: ${username}`);
        if (datos.some((k) => k !== "estado") || (!suspende && !reactiva)) {
          await bitacora(`Usuario actualizado: ${username}`);
        }
        return this.leer(c, ctx.empresaId, id);
      },
      MENSAJES_PG,
    );
  }

  async restablecerClave(
    ctx: ContextoSesion,
    id: number,
    dto: RestablecerClaveDto,
  ): Promise<void> {
    const hash = await bcrypt.hash(dto.clave_nueva, 12);
    await transaccion(this.db, async (c) => {
      const u = (
        await c.query(
          `SELECT username FROM gesnova.usuarios
            WHERE usuario_id = $1 AND empresa_id = $2 FOR UPDATE`,
          [id, ctx.empresaId],
        )
      ).rows[0];
      if (!u) throw new NotFoundException({ error: NO_ENCONTRADO });

      await c.query(
        `UPDATE gesnova.usuarios
            SET password_hash = $3, intentos_fallidos = 0, bloqueado_hasta = NULL
          WHERE usuario_id = $1 AND empresa_id = $2`,
        [id, ctx.empresaId, hash],
      );
      if (id === ctx.usuarioId) {
        // Propia clave: se conservan las sesiones, menos la actual, que sigue.
        await c.query(
          "DELETE FROM gesnova.sesiones WHERE usuario_id = $1 AND sesion_id <> $2",
          [id, ctx.sesionId],
        );
      } else {
        await c.query("DELETE FROM gesnova.sesiones WHERE usuario_id = $1", [id]);
      }
      await registrarBitacora(c, {
        empresaId: ctx.empresaId,
        usuarioId: ctx.usuarioId,
        descripcion: `Clave restablecida: ${u.username}`,
        tono: "warning",
      });
    });
  }

  private async leer(c: PoolClient, empresaId: number, id: number): Promise<Fila> {
    const r = await c.query(
      `SELECT ${SELECT} WHERE u.empresa_id = $1 AND u.usuario_id = $2`,
      [empresaId, id],
    );
    if (!r.rows[0]) throw new NotFoundException({ error: NO_ENCONTRADO });
    return r.rows[0];
  }

  private async exigirRol(c: PoolClient, rolId: number): Promise<void> {
    const r = await c.query("SELECT 1 FROM gesnova.roles WHERE rol_id = $1", [rolId]);
    if (!r.rows[0]) throw new BadRequestException({ error: "El rol no existe" });
  }

  /** Username y email son únicos en toda la base (sin distinguir mayúsculas). */
  private async exigirLibre(
    c: PoolClient,
    username?: string,
    email?: string,
    excluirId?: number,
  ): Promise<void> {
    const r = await c.query(
      `SELECT 1 FROM gesnova.usuarios
        WHERE (LOWER(username) = LOWER($1::text) OR LOWER(email) = LOWER($2::text))
          AND ($3::bigint IS NULL OR usuario_id <> $3::bigint)`,
      [username ?? null, email ?? null, excluirId ?? null],
    );
    if (r.rows[0]) throw new ConflictException({ error: DUPLICADO });
  }
}
