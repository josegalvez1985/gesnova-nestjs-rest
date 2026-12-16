import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Pool, PoolClient } from "pg";
import "./pg-types";

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;

  constructor(private readonly configService: ConfigService) {
    // pg ya trata require/prefer/verify-ca como verify-full (valida el certificado);
    // se explicita para evitar el aviso de deprecación y el cambio de semántica en pg v9.
    const connectionString = this.configService
      .get<string>("DATABASE_URL")
      ?.replace(/sslmode=(require|prefer|verify-ca)\b/, "sslmode=verify-full");

    this.pool = new Pool({
      connectionString,
      // Pool pequeño para comenzar. Ajustar según carga y límites de Neon.
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      // Corta consultas de más de 10 s (pg lo envía como parámetro de arranque).
      statement_timeout: 10_000,
    });

    this.pool.on("error", (error) => {
      this.logger.error("Error inesperado en una conexión PostgreSQL", error);
    });
  }

  async onModuleInit() {
    if (!this.configService.get<string>("DATABASE_URL")) {
      this.logger.warn(
        "DATABASE_URL no está configurada. La API inicia, pero las rutas de base de datos no estarán disponibles.",
      );
      return;
    }

    await this.pool.query("SELECT 1");
    this.logger.log("Conexión con PostgreSQL verificada");
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  async getClient(): Promise<PoolClient> {
    return this.pool.connect();
  }

  async checkConnection() {
    const result = await this.pool.query(
      "SELECT NOW() AS fecha_servidor, current_database() AS base_datos",
    );
    return result.rows[0];
  }
}
