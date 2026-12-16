import { UnauthorizedException } from "@nestjs/common";
import { PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";
import { AuthService } from "./auth.service";

const TOKEN = "ab".repeat(32);

describe("AuthService.validateSession", () => {
  const create = () => {
    const query = jest.fn();
    const client = { query, release: jest.fn() } as unknown as PoolClient;
    const db = { getClient: jest.fn().mockResolvedValue(client) } as unknown as DatabaseService;
    return { service: new AuthService(db), query, client };
  };
  const row = (over = {}) => ({
    usuario_id: "3", nombre: "Ana", username: "ana", email: "a@x.com",
    estado: "Activo", rol_id: "1", rol: "Administrador",
    empresa_id: "9", empresa: "Acme", ...over,
  });

  it("sin token: 401 Sesión no iniciada", async () => {
    const { service } = create();
    await expect(service.validateSession(undefined)).rejects.toMatchObject({
      response: { error: "Sesión no iniciada" },
    });
  });

  it("token inexistente o vencido: 401 Sesión vencida", async () => {
    const { service, query } = create();
    query.mockResolvedValueOnce({ rows: [] });
    await expect(service.validateSession(TOKEN)).rejects.toThrow(UnauthorizedException);
  });

  it("devuelve el usuario con ids numéricos y rol de la base", async () => {
    const { service, query, client } = create();
    query.mockResolvedValueOnce({ rows: [row()] });
    await expect(service.validateSession(TOKEN)).resolves.toMatchObject({
      usuario_id: 3, empresa_id: 9, rol: "Administrador", rol_id: 1, cambiar_clave: false,
    });
    expect(client.release).toHaveBeenCalled();
  });

  it("usuario sin rol: rol y rol_id null", async () => {
    const { service, query } = create();
    query.mockResolvedValueOnce({ rows: [row({ rol: null, rol_id: null })] });
    await expect(service.validateSession(TOKEN)).resolves.toMatchObject({ rol: null, rol_id: null });
  });

  it("suspendido: borra sus sesiones y responde 401", async () => {
    const { service, query } = create();
    query.mockResolvedValueOnce({ rows: [row({ estado: "Suspendido" })] }).mockResolvedValueOnce({ rows: [] });
    await expect(service.validateSession(TOKEN)).rejects.toMatchObject({
      response: { error: "Tu cuenta está suspendida. Comunicate con el administrador de tu empresa." },
    });
    expect(query.mock.calls[1][0]).toContain("DELETE FROM gesnova.sesiones");
  });
});

describe("formato del token", () => {
  const create = () => {
    const getClient = jest.fn();
    const service = new AuthService({ getClient } as unknown as DatabaseService);
    return { service, getClient };
  };

  it.each(["abc", "A".repeat(64), "g".repeat(64), "a".repeat(63), "a".repeat(65), "x' OR 1=1"])(
    "validateSession rechaza %p con 'Sesión vencida' sin tocar la base",
    async (token) => {
      const { service, getClient } = create();
      await expect(service.validateSession(token)).rejects.toMatchObject({
        status: 401,
        response: { error: "Sesión vencida" },
      });
      expect(getClient).not.toHaveBeenCalled();
    },
  );

  it("sin token sigue siendo 'Sesión no iniciada'", async () => {
    const { service } = create();
    await expect(service.validateSession(undefined)).rejects.toMatchObject({
      response: { error: "Sesión no iniciada" },
    });
    await expect(service.logout(undefined)).rejects.toMatchObject({
      response: { error: "Sesión no iniciada" },
    });
  });

  it("logout con formato inválido devuelve sin tocar la base", async () => {
    const { service, getClient } = create();
    await expect(service.logout("abc")).resolves.toBeUndefined();
    expect(getClient).not.toHaveBeenCalled();
  });
});
