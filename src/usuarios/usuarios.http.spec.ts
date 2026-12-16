/**
 * Pruebas HTTP de /usuarios y PATCH /auth/clave con AuthService y guards reales
 * y una base simulada (sin base real). La sesión se resuelve con el SELECT de
 * validateSession, así que el rol y el sesion_id salen de la "base" simulada.
 */
import { INestApplication } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { Test } from "@nestjs/testing";
import { configureApp } from "../app.setup";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../database/database.module";
import { DatabaseService } from "../database/database.service";
import { UsuariosModule } from "./usuarios.module";

type Llamada = { sql: string; params: unknown[] };
type Res = { rows: any[]; rowCount?: number };

const TOKEN = "ab".repeat(32);
const HASH_ACTUAL = bcrypt.hashSync("ClaveActual1", 4);
const FILA_SALIDA = {
  id: 9, nombre: "Beto", username: "beto", email: "beto@x.com", rol_id: 2,
  rol: "Técnico", estado: "Activo", ultimo_acceso: null, creado_en: "2026-01-01T00:00:00.000Z",
};

describe("usuarios y cambio de clave (HTTP, base simulada)", () => {
  let app: INestApplication;
  let base: string;
  let llamadas: Llamada[];
  let rol: string | null;
  let bloqueadoHasta: Date | null;
  let intentos: number;
  let respuesta: (sql: string, params: unknown[]) => Res | undefined;

  const client = {
    query: jest.fn(async (sql: string, params: unknown[] = []): Promise<Res> => {
      llamadas.push({ sql, params });
      if (sql.includes("FROM gesnova.sesiones s")) {
        return {
          rows: [{
            sesion_id: 55, usuario_id: 5, nombre: "Ana", username: "ana", email: "ana@x.com",
            estado: "Activo", rol_id: rol ? 1 : null, rol, empresa_id: 7, empresa: "Acme",
          }],
        };
      }
      if (sql.includes("SELECT password_hash, intentos_fallidos")) {
        return { rows: [{ password_hash: HASH_ACTUAL, intentos_fallidos: intentos, bloqueado_hasta: bloqueadoHasta }] };
      }
      return respuesta(sql, params) ?? { rows: [], rowCount: 0 };
    }),
    release: jest.fn(),
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [DatabaseModule, AuthModule, UsuariosModule],
    })
      .overrideProvider(DatabaseService)
      .useValue({ getClient: async () => client })
      .compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.listen(0);
    base = (await app.getUrl()).replace("[::1]", "localhost");
  });
  afterAll(() => app?.close());
  beforeEach(() => {
    llamadas = [];
    rol = "Administrador";
    bloqueadoHasta = null;
    intentos = 0;
    respuesta = () => undefined;
  });

  const http = async (metodo: string, ruta: string, cuerpo?: unknown, token = TOKEN) => {
    const res = await fetch(`${base}/api${ruta}`, {
      method: metodo,
      headers: { "Content-Type": "application/json", ...(token ? { "X-Gesnova-Token": token } : {}) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await res.text();
    return { status: res.status, body: texto ? JSON.parse(texto) : null };
  };
  const sqls = (parte: string) => llamadas.filter((l) => l.sql.includes(parte));

  describe("permisos y aislamiento", () => {
    it.each(["Técnico", "Solo lectura"])("rol %s recibe 403 en /usuarios", async (r) => {
      rol = r;
      const res = await http("GET", "/usuarios");
      expect(res).toEqual({ status: 403, body: { error: "No tenés permiso para esta acción" } });
      expect(sqls("FROM gesnova.usuarios u")).toHaveLength(0);
    });

    it("listar filtra por la empresa de la sesión y no usa SELECT *", async () => {
      respuesta = (sql) => (sql.includes("ORDER BY u.nombre") ? { rows: [FILA_SALIDA] } : undefined);
      const res = await http("GET", "/usuarios");
      expect(res.body).toEqual([FILA_SALIDA]);
      const q = sqls("ORDER BY u.nombre")[0];
      expect(q.params).toEqual([7]);
      expect(q.sql).not.toMatch(/SELECT\s+\*|password_hash|provisoria|intentos_fallidos|bloqueado_hasta/);
    });

    it("un id de otra empresa responde 404 (GET, PATCH y restablecer)", async () => {
      const g = await http("GET", "/usuarios/9");
      expect(g).toEqual({ status: 404, body: { error: "No se encontró el registro" } });
      expect(sqls("u.empresa_id = $1 AND u.usuario_id = $2")[0].params).toEqual([7, 9]);
      expect((await http("PATCH", "/usuarios/9", { nombre: "X" })).status).toBe(404);
      expect((await http("POST", "/usuarios/9/restablecer-clave", { clave_nueva: "Nueva1234" })).status).toBe(404);
      for (const l of sqls("FOR UPDATE")) expect(l.params).toEqual([9, 7]);
      expect(sqls("UPDATE gesnova.usuarios")).toHaveLength(0);
      expect(sqls("COMMIT")).toHaveLength(0);
      expect(sqls("ROLLBACK").length).toBeGreaterThan(0);
    });

    it("id inválido responde 400", async () => {
      expect((await http("GET", "/usuarios/abc")).body).toEqual({ error: "El id no es válido" });
    });
  });

  describe("POST /usuarios", () => {
    const valido = { nombre: "Beto", username: "beto", email: "beto@x.com", rol_id: 2, clave: "Clave1234" };
    const feliz = () => {
      respuesta = (sql) => {
        if (sql.includes("FROM gesnova.roles")) return { rows: [{}] };
        if (sql.includes("INSERT INTO gesnova.usuarios")) return { rows: [{ usuario_id: 9 }] };
        if (sql.includes("u.usuario_id = $2")) return { rows: [FILA_SALIDA] };
        return undefined;
      };
    };

    it("201 con la salida en lista blanca, empresa de la sesión, hash bcrypt y bitácora sin clave", async () => {
      feliz();
      const res = await http("POST", "/usuarios", valido);
      expect(res).toEqual({ status: 201, body: FILA_SALIDA });
      const ins = sqls("INSERT INTO gesnova.usuarios")[0];
      expect(ins.params.slice(0, 5)).toEqual([7, 2, "Beto", "beto", "beto@x.com"]);
      expect(await bcrypt.compare("Clave1234", ins.params[5] as string)).toBe(true);
      expect(bcrypt.getRounds(ins.params[5] as string)).toBe(12);
      const bit = sqls("INSERT INTO gesnova.bitacora")[0];
      expect(bit.params).toEqual([7, 5, "Usuario creado: beto", "success"]);
      expect(JSON.stringify(llamadas.filter((l) => l.sql.includes("bitacora")))).not.toContain("Clave1234");
      expect(sqls("COMMIT")).toHaveLength(1);
    });

    it("rol inexistente: 400 'El rol no existe'", async () => {
      respuesta = () => ({ rows: [] });
      expect(await http("POST", "/usuarios", valido)).toEqual({ status: 400, body: { error: "El rol no existe" } });
      expect(sqls("INSERT INTO gesnova.usuarios")).toHaveLength(0);
    });

    it("duplicado detectado antes de insertar: 409", async () => {
      respuesta = (sql) =>
        sql.includes("FROM gesnova.roles") || sql.includes("LOWER(username)") ? { rows: [{}] } : undefined;
      expect(await http("POST", "/usuarios", valido)).toEqual({
        status: 409, body: { error: "El usuario o el email ya está en uso" },
      });
      expect(sqls("INSERT INTO gesnova.usuarios")).toHaveLength(0);
    });

    it("duplicado por carrera (23505 al insertar): 409 con el mismo mensaje", async () => {
      respuesta = (sql) => {
        if (sql.includes("FROM gesnova.roles")) return { rows: [{}] };
        if (sql.includes("INSERT INTO gesnova.usuarios")) throw Object.assign(new Error("dup"), { code: "23505" });
        return undefined;
      };
      expect(await http("POST", "/usuarios", valido)).toEqual({
        status: 409, body: { error: "El usuario o el email ya está en uso" },
      });
    });

    it("validación: reglas de RegisterDto, rol_id obligatorio y campos extra", async () => {
      expect((await http("POST", "/usuarios", { ...valido, clave: "sololetras" })).body).toEqual({
        error: "La contraseña debe tener entre 8 y 100 caracteres, con letras y números",
      });
      expect((await http("POST", "/usuarios", { ...valido, username: "a b" })).status).toBe(400);
      expect((await http("POST", "/usuarios", { ...valido, email: "x" })).body).toEqual({ error: "Ingresá un correo válido" });
      const { rol_id: _omitido, ...sinRol } = valido;
      expect((await http("POST", "/usuarios", sinRol)).body).toEqual({ error: "El rol es obligatorio" });
      expect((await http("POST", "/usuarios", { ...valido, empresa_id: 99 })).body).toEqual({
        error: 'El campo "empresa_id" no está permitido',
      });
    });
  });

  describe("PATCH /usuarios/:id", () => {
    const setup = (actual = { rol_id: 2, estado: "Activo", username: "beto" }) => {
      respuesta = (sql) => {
        if (sql.includes("FOR UPDATE")) return { rows: [actual] };
        if (sql.includes("FROM gesnova.roles")) return { rows: [{}] };
        if (sql.includes("RETURNING username")) return { rows: [{ username: "beto" }] };
        if (sql.includes("u.usuario_id = $2")) return { rows: [FILA_SALIDA] };
        return undefined;
      };
    };

    it("{} responde 400 y clave no está permitida", async () => {
      expect((await http("PATCH", "/usuarios/9", {})).body).toEqual({ error: "No hay campos para actualizar" });
      expect((await http("PATCH", "/usuarios/9", { clave: "Clave1234" })).body).toEqual({
        error: 'El campo "clave" no está permitido',
      });
    });

    it("actualiza campos con parámetros y registra 'Usuario actualizado'", async () => {
      setup();
      const res = await http("PATCH", "/usuarios/9", { nombre: "Beto B", rol_id: 3 });
      expect(res).toEqual({ status: 200, body: FILA_SALIDA });
      const up = sqls("UPDATE gesnova.usuarios")[0];
      expect(up.sql).toContain("nombre = $3, rol_id = $4");
      expect(up.params).toEqual([9, 7, "Beto B", 3]);
      expect(sqls("INSERT INTO gesnova.bitacora")[0].params[2]).toBe("Usuario actualizado: beto");
    });

    it("rol_id inexistente: 400", async () => {
      setup();
      const base0 = respuesta;
      respuesta = (sql, p) => (sql.includes("FROM gesnova.roles") ? { rows: [] } : base0(sql, p));
      expect((await http("PATCH", "/usuarios/9", { rol_id: 99 })).body).toEqual({ error: "El rol no existe" });
    });

    it("username/email duplicado de otro usuario: 409 (excluye al propio registro)", async () => {
      setup();
      const base0 = respuesta;
      respuesta = (sql, p) => (sql.includes("LOWER(username)") ? { rows: [{}] } : base0(sql, p));
      expect(await http("PATCH", "/usuarios/9", { username: "otro" })).toEqual({
        status: 409, body: { error: "El usuario o el email ya está en uso" },
      });
      expect(sqls("LOWER(username)")[0].params).toEqual(["otro", null, 9]);
    });

    it("suspender borra sus sesiones en la misma transacción y registra 'suspendido'", async () => {
      setup();
      const res = await http("PATCH", "/usuarios/9", { estado: "Suspendido" });
      expect(res.status).toBe(200);
      const del = sqls("DELETE FROM gesnova.sesiones")[0];
      expect(del.params).toEqual([9]);
      const orden = llamadas.map((l) => l.sql.split(/\s/)[0]);
      expect(orden.indexOf("BEGIN")).toBeLessThan(llamadas.findIndex((l) => l === del));
      expect(llamadas.findIndex((l) => l === del)).toBeLessThan(orden.indexOf("COMMIT"));
      expect(sqls("INSERT INTO gesnova.bitacora").map((l) => l.params[2])).toEqual(["Usuario suspendido: beto"]);
    });

    it("reactivar pone intentos en 0 y bloqueo en NULL y registra 'reactivado'", async () => {
      setup({ rol_id: 2, estado: "Suspendido", username: "beto" });
      await http("PATCH", "/usuarios/9", { estado: "Activo" });
      const up = sqls("UPDATE gesnova.usuarios")[0];
      expect(up.sql).toContain("intentos_fallidos = 0, bloqueado_hasta = NULL");
      expect(sqls("DELETE FROM gesnova.sesiones")).toHaveLength(0);
      expect(sqls("INSERT INTO gesnova.bitacora").map((l) => l.params[2])).toEqual(["Usuario reactivado: beto"]);
    });

    it("sobre sí mismo: no puede suspenderse ni cambiar su rol (409); mismo rol y otros campos sí", async () => {
      setup({ rol_id: 1, estado: "Activo", username: "ana" });
      expect(await http("PATCH", "/usuarios/5", { estado: "Suspendido" })).toEqual({
        status: 409, body: { error: "No podés suspender tu propio usuario" },
      });
      expect(await http("PATCH", "/usuarios/5", { rol_id: 2 })).toEqual({
        status: 409, body: { error: "No podés cambiar tu propio rol" },
      });
      expect(sqls("UPDATE gesnova.usuarios")).toHaveLength(0);
      expect((await http("PATCH", "/usuarios/5", { rol_id: 1, nombre: "Ana P" })).status).toBe(200);
    });
  });

  describe("POST /usuarios/:id/restablecer-clave", () => {
    const setup = () => {
      respuesta = (sql) => (sql.includes("FOR UPDATE") ? { rows: [{ username: "beto" }] } : undefined);
    };

    it("usuario ajeno: 204, nueva clave hasheada, sin bloqueo y cierra TODAS sus sesiones", async () => {
      setup();
      const res = await http("POST", "/usuarios/9/restablecer-clave", { clave_nueva: "Nueva1234" });
      expect(res).toEqual({ status: 204, body: null });
      const up = sqls("UPDATE gesnova.usuarios")[0];
      expect(up.sql).toContain("intentos_fallidos = 0, bloqueado_hasta = NULL");
      expect(await bcrypt.compare("Nueva1234", up.params[2] as string)).toBe(true);
      const del = sqls("DELETE FROM gesnova.sesiones")[0];
      expect(del.sql).not.toContain("sesion_id");
      expect(del.params).toEqual([9]);
      expect(sqls("INSERT INTO gesnova.bitacora")[0].params).toEqual([7, 5, "Clave restablecida: beto", "warning"]);
      expect(JSON.stringify(sqls("bitacora"))).not.toContain("Nueva1234");
    });

    it("el propio admin: cierra sus otras sesiones y conserva la actual (55)", async () => {
      setup();
      expect((await http("POST", "/usuarios/5/restablecer-clave", { clave_nueva: "Nueva1234" })).status).toBe(204);
      const del = sqls("DELETE FROM gesnova.sesiones")[0];
      expect(del.sql).toContain("sesion_id <> $2");
      expect(del.params).toEqual([5, 55]);
    });

    it("política de clave y campos extra", async () => {
      expect((await http("POST", "/usuarios/9/restablecer-clave", { clave_nueva: "corta1" })).status).toBe(400);
      expect((await http("POST", "/usuarios/9/restablecer-clave", { clave: "Nueva1234" })).body).toEqual({
        error: 'El campo "clave" no está permitido',
      });
    });
  });

  describe("PATCH /auth/clave", () => {
    const cuerpo = { clave_actual: "ClaveActual1", clave_nueva: "ClaveNueva2" };

    it("OK: 204, guarda hash nuevo, cierra las otras sesiones y mantiene la actual", async () => {
      const res = await http("PATCH", "/auth/clave", cuerpo);
      expect(res).toEqual({ status: 204, body: null });
      const up = sqls("SET password_hash")[0];
      expect(await bcrypt.compare("ClaveNueva2", up.params[0] as string)).toBe(true);
      expect(bcrypt.getRounds(up.params[0] as string)).toBe(12);
      expect(up.sql).toContain("intentos_fallidos = 0, bloqueado_hasta = NULL");
      const del = sqls("DELETE FROM gesnova.sesiones")[0];
      expect(del.sql).toContain("sesion_id <> $2");
      expect(del.params).toEqual([5, 55]);
      expect(sqls("INSERT INTO gesnova.bitacora")[0].params).toEqual([7, 5, "Clave cambiada", "primary"]);
      expect(JSON.stringify(sqls("bitacora"))).not.toContain("ClaveNueva2");
      expect(sqls("COMMIT")).toHaveLength(1);
    });

    it("busca al usuario por usuario_id y empresa_id de la sesión", async () => {
      await http("PATCH", "/auth/clave", cuerpo);
      expect(sqls("SELECT password_hash")[0].params).toEqual([5, 7]);
    });

    it("clave actual incorrecta: 400 (nunca 401) e incrementa intentos", async () => {
      intentos = 2;
      const res = await http("PATCH", "/auth/clave", { ...cuerpo, clave_actual: "Equivocada1" });
      expect(res).toEqual({ status: 400, body: { error: "La clave actual no es correcta" } });
      const up = sqls("SET intentos_fallidos = $1")[0];
      expect(up.params).toEqual([3, 5]);
      expect(sqls("COMMIT")).toHaveLength(1);
      expect(sqls("SET password_hash")).toHaveLength(0);
      expect(sqls("DELETE FROM gesnova.sesiones")).toHaveLength(0);
    });

    it("el 5.º intento fallido bloquea 15 minutos y responde 400", async () => {
      intentos = 4;
      const res = await http("PATCH", "/auth/clave", { ...cuerpo, clave_actual: "Equivocada1" });
      expect(res.status).toBe(400);
      const up = sqls("INTERVAL '15 minutes'")[0];
      expect(up.sql).toContain("intentos_fallidos = 0");
      expect(up.params).toEqual([5]);
    });

    it("cuenta bloqueada: 400 con el mensaje de bloqueo del login, sin tocar nada", async () => {
      bloqueadoHasta = new Date(Date.now() + 60_000);
      const res = await http("PATCH", "/auth/clave", cuerpo);
      expect(res).toEqual({
        status: 400,
        body: { error: "Ingreso bloqueado por 5 intentos fallidos. Probá de nuevo en 15 minutos." },
      });
      expect(sqls("UPDATE gesnova.usuarios")).toHaveLength(0);
    });

    it("misma clave: 400 (strings iguales y también comparando contra el hash)", async () => {
      const igual = await http("PATCH", "/auth/clave", { clave_actual: "ClaveActual1", clave_nueva: "ClaveActual1" });
      expect(igual).toEqual({ status: 400, body: { error: "La nueva clave debe ser distinta de la actual" } });
      expect(sqls("SET password_hash")).toHaveLength(0);
      expect(sqls("COMMIT")).toHaveLength(0);
    });

    it("clave actual incorrecta e igual a la nueva: sigue contando como clave incorrecta", async () => {
      const res = await http("PATCH", "/auth/clave", { clave_actual: "Equivocada1", clave_nueva: "Equivocada1" });
      expect(res.body).toEqual({ error: "La clave actual no es correcta" });
      expect(sqls("SET intentos_fallidos = $1")).toHaveLength(1);
    });

    it('"Solo lectura" y usuario sin rol pueden usarla', async () => {
      for (const r of ["Solo lectura", null]) {
        rol = r;
        expect((await http("PATCH", "/auth/clave", cuerpo)).status).toBe(204);
      }
    });

    it("sin sesión: 401; política de clave y campos extra: 400", async () => {
      expect((await http("PATCH", "/auth/clave", cuerpo, "")).status).toBe(401);
      expect((await http("PATCH", "/auth/clave", { ...cuerpo, clave_nueva: "corta1" })).status).toBe(400);
      expect((await http("PATCH", "/auth/clave", { ...cuerpo, extra: 1 })).body).toEqual({
        error: 'El campo "extra" no está permitido',
      });
    });
  });
});
