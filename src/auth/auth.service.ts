import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import { PoolClient } from "pg";
import { registrarBitacora } from "../common/bitacora";
import { transaccion } from "../common/db";
import { DatabaseService } from "../database/database.service";
import { CambiarClaveDto, LoginDto, RegisterDto } from "./dto/auth.dto";

const TOKEN_FORMAT = /^[0-9a-f]{64}$/;
const SUSPENDED_MESSAGE =
  "Tu cuenta está suspendida. Comunicate con el administrador de tu empresa.";

const BLOCKED_MESSAGE =
  "Ingreso bloqueado por 5 intentos fallidos. Probá de nuevo en 15 minutos.";
const MAX_ATTEMPTS = 5;

type UserRow = {
  usuario_id: string | number;
  nombre: string;
  username: string;
  email: string;
  password_hash: string | null;
  intentos_fallidos: string | number;
  bloqueado_hasta: Date | string | null;
  estado: string;
  rol: string;
  empresa_id: string | number;
  empresa: string;
};

export type SessionUser = {
  sesion_id: number;
  usuario_id: number;
  empresa_id: number;
  rol: string | null;
  rol_id: number | null;
  nombre: string;
  username: string;
  email: string;
  empresa: string;
  cambiar_clave: boolean;
};

type Profile = {
  id: number;
  nombre: string;
  username: string;
  email: string;
  rol: string | null;
  empresa_id: number;
  empresa: string;
  cambiar_clave: boolean;
};

type LoginResponse = {
  token: string;
  vence_en: string;
  usuario: Profile;
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly dummyHash = bcrypt.hashSync("dummy-password", 12);

  constructor(private readonly databaseService: DatabaseService) {}

  async register(dto: RegisterDto): Promise<{ email: string }> {
    const passwordHash = await bcrypt.hash(dto.clave, 12);
    const client = await this.databaseService.getClient();
    let transactionComplete = false;

    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO gesnova.roles (nombre) VALUES ('Administrador') ON CONFLICT (nombre) DO NOTHING",
      );

      const role = await client.query(
        "SELECT rol_id FROM gesnova.roles WHERE nombre = 'Administrador'",
      );
      if (!role.rows[0]) {
        throw new InternalServerErrorException({
          error: "No se pudo preparar el rol de administrador",
        });
      }

      if (dto.ruc) {
        const existingRuc = await client.query(
          "SELECT 1 FROM gesnova.empresas WHERE ruc = $1",
          [dto.ruc],
        );
        if (existingRuc.rows[0]) {
          throw new ConflictException({
            error: "Ya existe una empresa con ese RUC",
          });
        }
      }

      const existingUsername = await client.query(
        "SELECT 1 FROM gesnova.usuarios WHERE LOWER(username) = LOWER($1)",
        [dto.username],
      );
      if (existingUsername.rows[0]) {
        throw new ConflictException({
          error: "Ese nombre de usuario ya está en uso",
        });
      }

      const existingEmail = await client.query(
        "SELECT 1 FROM gesnova.usuarios WHERE LOWER(email) = LOWER($1)",
        [dto.email],
      );
      if (existingEmail.rows[0]) {
        throw new ConflictException({
          error: "Ya existe una cuenta con ese correo",
        });
      }

      const company = await client.query(
        `INSERT INTO gesnova.empresas
         (nombre_comercial, ruc, moneda, zona_horaria)
         VALUES ($1, $2, $3, $4)
         RETURNING empresa_id`,
        [dto.empresa, dto.ruc || null, dto.moneda, dto.zona_horaria],
      );
      const empresaId = company.rows[0].empresa_id as string | number;

      const user = await client.query(
        `INSERT INTO gesnova.usuarios
         (empresa_id, rol_id, nombre, username, email, password_hash, estado)
         VALUES ($1, $2, $3, $4, $5, $6, 'Activo')
         RETURNING usuario_id`,
        [
          empresaId,
          role.rows[0].rol_id,
          dto.nombre,
          dto.username,
          dto.email,
          passwordHash,
        ],
      );
      const usuarioId = user.rows[0].usuario_id as string | number;

      await client.query(
        `INSERT INTO gesnova.bitacora
         (empresa_id, usuario_id, descripcion, tono)
         VALUES ($1, $2, $3, 'success')`,
        [empresaId, usuarioId, `Empresa registrada: ${dto.empresa}`],
      );

      await client.query("COMMIT");
      transactionComplete = true;
      return { email: dto.email };
    } catch (error) {
      if (!transactionComplete) {
        await this.rollback(client);
      }

      if (this.isUniqueViolation(error)) {
        throw new ConflictException({
          error: "Ya existe una cuenta o empresa con esos datos",
        });
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async login(dto: LoginDto): Promise<LoginResponse> {
    const client = await this.databaseService.getClient();
    let transactionComplete = false;

    try {
      await client.query("BEGIN");
      const ident = dto.usuario.toLowerCase();
      const result = await client.query(
        `SELECT u.usuario_id, u.nombre, u.username, u.email,
                u.password_hash, u.intentos_fallidos, u.bloqueado_hasta,
                u.estado, r.nombre AS rol,
                e.empresa_id, e.nombre_comercial AS empresa
           FROM gesnova.usuarios u
           JOIN gesnova.roles r ON r.rol_id = u.rol_id
           JOIN gesnova.empresas e ON e.empresa_id = u.empresa_id
          WHERE ($1 LIKE '%@%' AND LOWER(u.email) = $1)
             OR ($1 NOT LIKE '%@%' AND LOWER(u.username) = $1)
          FOR UPDATE OF u`,
        [ident],
      );

      const row = result.rows[0] as UserRow | undefined;
      if (!row) {
        await bcrypt.compare(dto.clave, this.dummyHash);
        throw new UnauthorizedException({
          error: "Usuario o contraseña incorrectos",
        });
      }

      if (
        row.bloqueado_hasta &&
        new Date(row.bloqueado_hasta).getTime() > Date.now()
      ) {
        throw new UnauthorizedException({
          error: BLOCKED_MESSAGE,
        });
      }

      const valid = await bcrypt.compare(
        dto.clave,
        row.password_hash || this.dummyHash,
      );
      if (!valid) {
        const attempts = Number(row.intentos_fallidos) + 1;
        if (attempts >= MAX_ATTEMPTS) {
          await client.query(
            `UPDATE gesnova.usuarios
                SET intentos_fallidos = 0,
                    bloqueado_hasta = NOW() + INTERVAL '15 minutes'
              WHERE usuario_id = $1`,
            [row.usuario_id],
          );
        } else {
          await client.query(
            `UPDATE gesnova.usuarios
                SET intentos_fallidos = $1
              WHERE usuario_id = $2`,
            [attempts, row.usuario_id],
          );
        }
        await client.query("COMMIT");
        transactionComplete = true;
        throw new UnauthorizedException({
          error: "Usuario o contraseña incorrectos",
        });
      }

      if (row.estado === "Suspendido") {
        await client.query(
          "DELETE FROM gesnova.sesiones WHERE usuario_id = $1",
          [row.usuario_id],
        );
        await client.query("COMMIT");
        transactionComplete = true;
        throw new UnauthorizedException({ error: SUSPENDED_MESSAGE });
      }

      await client.query(
        `UPDATE gesnova.usuarios
            SET intentos_fallidos = 0,
                bloqueado_hasta = NULL,
                ultimo_acceso = NOW()
          WHERE usuario_id = $1`,
        [row.usuario_id],
      );
      await client.query("DELETE FROM gesnova.sesiones WHERE vence_en < NOW()");

      const token = randomBytes(32).toString("hex");
      const tokenHash = this.hashToken(token);
      const expiration = new Date(
        Date.now() +
          (dto.recordar ? 30 * 24 * 60 * 60 * 1000 : 8 * 60 * 60 * 1000),
      );
      await client.query(
        `INSERT INTO gesnova.sesiones (usuario_id, token_hash, vence_en)
         VALUES ($1, $2, $3)`,
        [row.usuario_id, tokenHash, expiration],
      );

      await client.query("COMMIT");
      transactionComplete = true;
      return {
        token,
        vence_en: expiration.toISOString(),
        usuario: this.buildProfile(row),
      };
    } catch (error) {
      if (!transactionComplete) {
        await this.rollback(client);
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async profile(token?: string): Promise<Profile> {
    return this.profileFromSession(await this.validateSession(token));
  }

  /**
   * Valida el token y devuelve el usuario de la sesión (rol leído de la base
   * en cada llamada). Un usuario suspendido pierde sus sesiones y recibe 401.
   */
  async validateSession(token?: string): Promise<SessionUser> {
    if (!token) {
      throw new UnauthorizedException({ error: "Sesión no iniciada" });
    }
    if (!TOKEN_FORMAT.test(token)) {
      throw new UnauthorizedException({ error: "Sesión vencida" });
    }

    const client = await this.databaseService.getClient();
    try {
      const result = await client.query(
        `SELECT s.sesion_id, u.usuario_id, u.nombre, u.username, u.email, u.estado,
                u.rol_id, r.nombre AS rol,
                e.empresa_id, e.nombre_comercial AS empresa
           FROM gesnova.sesiones s
           JOIN gesnova.usuarios u ON u.usuario_id = s.usuario_id
           LEFT JOIN gesnova.roles r ON r.rol_id = u.rol_id
           JOIN gesnova.empresas e ON e.empresa_id = u.empresa_id
          WHERE s.token_hash = $1 AND s.vence_en > NOW()`,
        [this.hashToken(token)],
      );
      const row = result.rows[0] as
        | (UserRow & {
            rol_id: string | number | null;
            sesion_id: string | number;
          })
        | undefined;
      if (!row) {
        throw new UnauthorizedException({ error: "Sesión vencida" });
      }
      if (row.estado === "Suspendido") {
        await client.query(
          "DELETE FROM gesnova.sesiones WHERE usuario_id = $1",
          [row.usuario_id],
        );
        throw new UnauthorizedException({ error: SUSPENDED_MESSAGE });
      }
      return {
        sesion_id: Number(row.sesion_id),
        usuario_id: Number(row.usuario_id),
        empresa_id: Number(row.empresa_id),
        rol: row.rol ?? null,
        rol_id: row.rol_id == null ? null : Number(row.rol_id),
        nombre: row.nombre,
        username: row.username,
        email: row.email,
        empresa: row.empresa,
        // Pendiente 17: usuarios.cambiar_clave no existe en el esquema.
        // Cuando se apruebe, leer u.cambiar_clave aquí; el guard ya lo respeta.
        cambiar_clave: false,
      };
    } finally {
      client.release();
    }
  }

  profileFromSession(user: SessionUser): Profile {
    return {
      id: user.usuario_id,
      nombre: user.nombre,
      username: user.username,
      email: user.email,
      rol: user.rol,
      empresa_id: user.empresa_id,
      empresa: user.empresa,
      cambiar_clave: user.cambiar_clave,
    };
  }

  /**
   * Cambia la clave del propio usuario y cierra sus OTRAS sesiones. Una clave
   * actual incorrecta cuenta para el bloqueo del login, pero siempre responde
   * 400 (el front cierra la sesión ante un 401).
   */
  async cambiarClave(user: SessionUser, dto: CambiarClaveDto): Promise<void> {
    const mismaClave = () =>
      new BadRequestException({
        error: "La nueva clave debe ser distinta de la actual",
      });
    const incorrecta = () =>
      new BadRequestException({ error: "La clave actual no es correcta" });
    const nuevoHash = await bcrypt.hash(dto.clave_nueva, 12);

    const fallo = await transaccion(this.databaseService, async (c) => {
      const r = await c.query(
        `SELECT password_hash, intentos_fallidos, bloqueado_hasta
           FROM gesnova.usuarios
          WHERE usuario_id = $1 AND empresa_id = $2
          FOR UPDATE`,
        [user.usuario_id, user.empresa_id],
      );
      const row = r.rows[0] as
        | Pick<UserRow, "password_hash" | "intentos_fallidos" | "bloqueado_hasta">
        | undefined;
      if (!row) throw incorrecta();
      if (
        row.bloqueado_hasta &&
        new Date(row.bloqueado_hasta).getTime() > Date.now()
      ) {
        throw new BadRequestException({ error: BLOCKED_MESSAGE });
      }

      const hash = row.password_hash || this.dummyHash;
      if (!(await bcrypt.compare(dto.clave_actual, hash))) {
        const attempts = Number(row.intentos_fallidos) + 1;
        if (attempts >= MAX_ATTEMPTS) {
          await c.query(
            `UPDATE gesnova.usuarios
                SET intentos_fallidos = 0,
                    bloqueado_hasta = NOW() + INTERVAL '15 minutes'
              WHERE usuario_id = $1`,
            [user.usuario_id],
          );
        } else {
          await c.query(
            "UPDATE gesnova.usuarios SET intentos_fallidos = $1 WHERE usuario_id = $2",
            [attempts, user.usuario_id],
          );
        }
        return true; // se confirma el contador y luego se responde 400
      }
      if (
        dto.clave_actual === dto.clave_nueva ||
        (await bcrypt.compare(dto.clave_nueva, hash))
      ) {
        throw mismaClave();
      }

      await c.query(
        `UPDATE gesnova.usuarios
            SET password_hash = $1, intentos_fallidos = 0, bloqueado_hasta = NULL
          WHERE usuario_id = $2`,
        [nuevoHash, user.usuario_id],
      );
      await c.query(
        "DELETE FROM gesnova.sesiones WHERE usuario_id = $1 AND sesion_id <> $2",
        [user.usuario_id, user.sesion_id],
      );
      await registrarBitacora(c, {
        empresaId: user.empresa_id,
        usuarioId: user.usuario_id,
        descripcion: "Clave cambiada",
        tono: "primary",
      });
      return false;
    });
    if (fallo) throw incorrecta();
  }

  async logout(token?: string): Promise<void> {
    if (!token) {
      throw new UnauthorizedException({ error: "Sesión no iniciada" });
    }
    if (!TOKEN_FORMAT.test(token)) return;

    const client = await this.databaseService.getClient();
    try {
      await client.query("DELETE FROM gesnova.sesiones WHERE token_hash = $1", [
        this.hashToken(token),
      ]);
    } finally {
      client.release();
    }
  }

  private buildProfile(row: UserRow): Profile {
    return {
      id: Number(row.usuario_id),
      nombre: row.nombre,
      username: row.username,
      email: row.email,
      rol: row.rol,
      empresa_id: Number(row.empresa_id),
      empresa: row.empresa,
      cambiar_clave: false,
    };
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private isUniqueViolation(error: unknown): boolean {
    return (error as { code?: string }).code === "23505";
  }

  private async rollback(client: PoolClient): Promise<void> {
    try {
      await client.query("ROLLBACK");
    } catch (error) {
      this.logger.error(
        "No se pudo revertir la transacción de autenticación",
        error,
      );
    }
  }
}
