import * as bcrypt from "bcryptjs";
import { PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";
import { AuthService } from "./auth.service";

describe("AuthService", () => {
  const createService = () => {
    const query = jest.fn();
    const client = {
      query,
      release: jest.fn(),
    } as unknown as PoolClient;
    const databaseService = {
      getClient: jest.fn().mockResolvedValue(client),
    } as unknown as DatabaseService;

    return {
      service: new AuthService(databaseService),
      query,
      client,
    };
  };

  it("registra una empresa y su administrador", async () => {
    const { service, query, client } = createService();
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ rol_id: 1 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ empresa_id: 10 }] })
      .mockResolvedValueOnce({ rows: [{ usuario_id: 20 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(
      service.register({
        empresa: "Servicios Técnicos",
        ruc: "80012345-6",
        moneda: "PYG",
        zona_horaria: "America/Asuncion",
        nombre: "Ana Pérez",
        username: "ana",
        email: "ana@empresa.com",
        clave: "ClaveSegura123",
      }),
    ).resolves.toEqual({ email: "ana@empresa.com" });

    expect(query).toHaveBeenCalledWith("BEGIN");
    expect(query).toHaveBeenCalledWith("COMMIT");
    expect(client.release).toHaveBeenCalled();
  });

  it("crea una sesión al iniciar sesión con la contraseña correcta", async () => {
    const { service, query, client } = createService();
    const passwordHash = await bcrypt.hash("ClaveSegura123", 12);
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            usuario_id: 20,
            nombre: "Ana Pérez",
            username: "ana",
            email: "ana@empresa.com",
            password_hash: passwordHash,
            intentos_fallidos: 0,
            bloqueado_hasta: null,
            estado: "Activo",
            rol: "Administrador",
            empresa_id: 10,
            empresa: "Servicios Técnicos",
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const response = await service.login({
      usuario: "ana",
      clave: "ClaveSegura123",
      recordar: false,
    });

    expect(response.token).toHaveLength(64);
    expect(response.usuario).toMatchObject({
      id: 20,
      nombre: "Ana Pérez",
      rol: "Administrador",
      empresa_id: 10,
      cambiar_clave: false,
    });
    expect(query).toHaveBeenCalledWith("COMMIT");
    expect(client.release).toHaveBeenCalled();
  });

  it("borra las sesiones y rechaza el login de un usuario suspendido", async () => {
    const { service, query, client } = createService();
    const passwordHash = await bcrypt.hash("ClaveSegura123", 12);
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            usuario_id: 20,
            password_hash: passwordHash,
            intentos_fallidos: 0,
            bloqueado_hasta: null,
            estado: "Suspendido",
          },
        ],
      })
      .mockResolvedValue({ rows: [] });

    await expect(
      service.login({
        usuario: "ana",
        clave: "ClaveSegura123",
        recordar: false,
      }),
    ).rejects.toMatchObject({
      response: {
        error:
          "Tu cuenta está suspendida. Comunicate con el administrador de tu empresa.",
      },
    });

    expect(query).toHaveBeenCalledWith(
      "DELETE FROM gesnova.sesiones WHERE usuario_id = $1",
      [20],
    );
    expect(query).toHaveBeenCalledWith("COMMIT");
    expect(query).not.toHaveBeenCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalled();
  });

  it("desconecta a un usuario suspendido al consultar el perfil", async () => {
    const { service, query, client } = createService();
    query
      .mockResolvedValueOnce({ rows: [{ usuario_id: 20, estado: "Suspendido" }] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(service.profile("a".repeat(64))).rejects.toMatchObject({
      status: 401,
      response: {
        error:
          "Tu cuenta está suspendida. Comunicate con el administrador de tu empresa.",
      },
    });

    expect(query).toHaveBeenCalledWith(
      "DELETE FROM gesnova.sesiones WHERE usuario_id = $1",
      [20],
    );
    expect(client.release).toHaveBeenCalled();
  });
});
