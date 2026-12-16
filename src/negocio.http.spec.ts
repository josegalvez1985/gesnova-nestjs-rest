/**
 * Pruebas HTTP de los endpoints de negocio con una base simulada (sin base real).
 * Verifican: sesión obligatoria, empresa siempre de la sesión, rechazo de campos extra,
 * mensajes de validación, ids inválidos, 404 y FK de otra empresa. El SQL real queda
 * pendiente de verificar contra una base de pruebas (ver test/aislamiento-tenant.e2e-spec.ts).
 */
import { INestApplication } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { configureApp } from "./app.setup";
import { AuthGuard } from "./auth/auth.guard";
import { AuthService } from "./auth/auth.service";
import { RolesGuard } from "./auth/roles.guard";
import { ActividadesModule } from "./actividades/actividades.module";
import { ClientesModule } from "./clientes/clientes.module";
import { EmpresaModule } from "./empresa/empresa.module";
import { EquiposModule } from "./equipos/equipos.module";
import { LecturasModule } from "./lecturas/lecturas.module";
import { MantenimientosModule } from "./mantenimientos/mantenimientos.module";
import { OrdenesModule } from "./ordenes/ordenes.module";
import { ProductosModule } from "./productos/productos.module";
import { ProveedoresModule } from "./proveedores/proveedores.module";
import { ServiciosModule } from "./servicios/servicios.module";
import { SucursalesModule } from "./sucursales/sucursales.module";
import { TecnicosModule } from "./tecnicos/tecnicos.module";
import { DatabaseModule } from "./database/database.module";
import { DatabaseService } from "./database/database.service";

type Llamada = { sql: string; params: unknown[] };

describe("endpoints de negocio (HTTP, base simulada)", () => {
  let app: INestApplication;
  let base: string;
  let llamadas: Llamada[];
  let respuesta: (
    sql: string,
    params: unknown[],
  ) => { rows: unknown[]; rowCount?: number };

  const client = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      llamadas.push({ sql, params });
      return respuesta(sql, params);
    }),
    release: jest.fn(),
  };
  const sesion = {
    usuario_id: 5,
    empresa_id: 7,
    rol: "Administrador",
    rol_id: 1,
    nombre: "Ana",
    username: "ana",
    email: "ana@x.com",
    empresa: "Acme",
    cambiar_clave: false,
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [
        DatabaseModule,
        EmpresaModule,
        SucursalesModule,
        ClientesModule,
        ProveedoresModule,
        ServiciosModule,
        TecnicosModule,
        ProductosModule,
        EquiposModule,
        OrdenesModule,
        MantenimientosModule,
        ActividadesModule,
        LecturasModule,
      ],
      providers: [
        {
          provide: AuthService,
          useValue: {
            validateSession: async (t?: string) => {
              if (t !== "tok") {
                const { UnauthorizedException } =
                  await import("@nestjs/common");
                throw new UnauthorizedException({
                  error: "Sesión no iniciada",
                });
              }
              return sesion;
            },
          },
        },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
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
    sesion.rol = "Administrador";
    llamadas = [];
    respuesta = () => ({ rows: [], rowCount: 0 });
  });

  const http = async (
    metodo: string,
    ruta: string,
    cuerpo?: unknown,
    token = "tok",
  ) => {
    const res = await fetch(`${base}/api${ruta}`, {
      method: metodo,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "X-Gesnova-Token": token } : {}),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await res.text();
    return { status: res.status, body: texto ? JSON.parse(texto) : null };
  };

  const RECURSOS: Record<
    string,
    { valido: Record<string, unknown>; falta: string; mensajeFalta: string }
  > = {
    sucursales: {
      valido: { nombre: "S", ciudad: "C" },
      falta: "ciudad",
      mensajeFalta: 'El campo "ciudad" es obligatorio',
    },
    clientes: {
      valido: { nombre: "N", contacto: "C", email: "a@b.com" },
      falta: "email",
      mensajeFalta: 'El campo "email" es obligatorio',
    },
    proveedores: {
      valido: { nombre: "N", categoria_id: 1 },
      falta: "categoria_id",
      mensajeFalta: 'El campo "categoria_id" es obligatorio',
    },
    servicios: {
      valido: { nombre: "N", categoria_id: 1, precio: 10 },
      falta: "precio",
      mensajeFalta: 'El campo "precio" es obligatorio',
    },
    tecnicos: {
      valido: { nombre: "N", email: "a@b.com", categoria_id: 1 },
      falta: "nombre",
      mensajeFalta: 'El campo "nombre" es obligatorio',
    },
    productos: {
      valido: { descripcion: "D", stock: 1, precio: 1 },
      falta: "descripcion",
      mensajeFalta: 'El campo "descripcion" es obligatorio',
    },
    equipos: {
      valido: { nombre: "N", cliente_id: 1, categoria_id: 1 },
      falta: "cliente_id",
      mensajeFalta: 'El campo "cliente_id" es obligatorio',
    },
    ordenes: {
      valido: { cliente_id: 1, descripcion: "D" },
      falta: "descripcion",
      mensajeFalta: 'El campo "descripcion" es obligatorio',
    },
    mantenimientos: {
      valido: { equipo_id: 1, fecha_proximo: "2026-12-01" },
      falta: "fecha_proximo",
      mensajeFalta: 'El campo "fecha_proximo" es obligatorio',
    },
    actividades: {
      valido: { titulo: "T", tecnico_id: 1, fecha: "2026-12-01" },
      falta: "titulo",
      mensajeFalta: 'El campo "titulo" es obligatorio',
    },
  };

  for (const [ruta, r] of Object.entries(RECURSOS)) {
    describe(`/${ruta}`, () => {
      it("sin token responde 401 en los cinco verbos", async () => {
        for (const [m, p] of [
          ["GET", ""],
          ["GET", "/1"],
          ["POST", ""],
          ["PATCH", "/1"],
          ["DELETE", "/1"],
        ]) {
          const res = await http(
            m!,
            `/${ruta}${p}`,
            m === "POST" || m === "PATCH" ? {} : undefined,
            "",
          );
          expect(res.status).toBe(401);
          expect(res.body).toEqual({ error: "Sesión no iniciada" });
        }
        expect(llamadas).toHaveLength(0);
      });

      it("el listado filtra por la empresa de la sesión", async () => {
        const res = await http("GET", `/${ruta}`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
        expect(llamadas).toHaveLength(1);
        expect(llamadas[0]!.sql).toContain("r.empresa_id = $1");
        expect(llamadas[0]!.params).toEqual([7]);
      });

      it("un id de otra empresa (sin filas) da 404 con { error }", async () => {
        for (const m of ["GET", "DELETE"]) {
          const res = await http(m, `/${ruta}/99`);
          expect(res.status).toBe(404);
          expect(res.body).toEqual({ error: "No se encontró el registro" });
        }
        const patch = await http("PATCH", `/${ruta}/99`, r.valido);
        expect(patch.status).toBe(404);
        for (const l of llamadas.filter((x) => x.params.length))
          expect(l.params).toContain(7);
      });

      it("id no numérico da 400", async () => {
        for (const id of ["abc", "0", "-1", "1.5"]) {
          const res = await http("GET", `/${ruta}/${id}`);
          expect(res.status).toBe(400);
          expect(res.body).toEqual({ error: "El id no es válido" });
        }
      });

      it("POST con empresa_id o un campo extra da 400 sin tocar la base", async () => {
        for (const extra of ["empresa_id", "foo", "id", "creado_en"]) {
          const res = await http("POST", `/${ruta}`, {
            ...r.valido,
            [extra]: 1,
          });
          expect(res.status).toBe(400);
          expect(res.body).toEqual({
            error: `El campo "${extra}" no está permitido`,
          });
        }
        expect(
          (await http("PATCH", `/${ruta}/1`, { empresa_id: 9 })).body,
        ).toEqual({
          error: 'El campo "empresa_id" no está permitido',
        });
        expect(llamadas).toHaveLength(0);
      });

      it("POST sin un obligatorio o con espacios da 400 con el nombre del campo", async () => {
        const sin = { ...r.valido };
        delete sin[r.falta];
        expect((await http("POST", `/${ruta}`, sin)).body).toEqual({
          error: r.mensajeFalta,
        });
        const vacio = await http("POST", `/${ruta}`, {
          ...sin,
          [r.falta]: "   ",
        });
        expect(vacio.status).toBe(400);
        expect(llamadas).toHaveLength(0);
      });

      it("PATCH vacío da 400", async () => {
        const res = await http("PATCH", `/${ruta}/1`, {});
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: "No hay campos para actualizar" });
      });
    });
  }

  it("clientes: estado fuera de lista, email inválido y largo excedido dan 400", async () => {
    const ok = { nombre: "N", contacto: "C", email: "a@b.com" };
    expect(
      (await http("POST", "/clientes", { ...ok, estado: "activo" })).body,
    ).toEqual({
      error: 'El campo "estado" debe ser uno de: Activo, Inactivo',
    });
    expect(
      (await http("POST", "/clientes", { ...ok, email: "x" })).body,
    ).toEqual({
      error: 'El campo "email" no tiene un formato válido',
    });
    expect(
      (await http("POST", "/clientes", { ...ok, nombre: "x".repeat(151) }))
        .body,
    ).toEqual({
      error: 'El campo "nombre" debe tener hasta 150 caracteres',
    });
    expect(
      (await http("POST", "/clientes", { ...ok, fecha_alta: "2026-02-31" }))
        .status,
    ).toBe(400);
  });

  it("servicios: precio negativo, con 3 decimales o como texto da 400", async () => {
    const ok = { nombre: "N", categoria_id: 1 };
    expect(
      (await http("POST", "/servicios", { ...ok, precio: -1 })).body,
    ).toEqual({
      error: 'El campo "precio" debe ser un número mayor o igual a 0',
    });
    expect(
      (await http("POST", "/servicios", { ...ok, precio: 1.234 })).status,
    ).toBe(400);
    expect(
      (await http("POST", "/servicios", { ...ok, precio: "10" })).status,
    ).toBe(400);
  });

  it("clientes: POST válido inserta con la empresa de la sesión y opcionales vacíos como null", async () => {
    respuesta = (sql) => {
      if (sql.includes("FROM gesnova.empresas"))
        return { rows: [{ hoy: "2026-12-16", prefijo_ot: "OT-" }] };
      if (sql.startsWith("INSERT INTO gesnova.clientes"))
        return { rows: [{ id: 3 }] };
      if (sql.includes("FROM gesnova.clientes r"))
        return { rows: [{ id: 3, nombre: "N" }] };
      return { rows: [] };
    };
    const res = await http("POST", "/clientes", {
      nombre: " N ",
      contacto: "C",
      email: "a@b.com",
      telefono: "  ",
    });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: 3, nombre: "N" });
    const insert = llamadas.find((l) =>
      l.sql.startsWith("INSERT INTO gesnova.clientes"),
    )!;
    expect(insert.params[0]).toBe(7);
    expect(insert.params).toContain(null);
    expect(insert.params).toContain("2026-12-16");
    expect(insert.params).not.toContain(" N ");
    const bit = llamadas.find((l) => l.sql.includes("gesnova.bitacora"))!;
    expect(bit.params.slice(0, 2)).toEqual([7, 5]);
    expect(llamadas.map((l) => l.sql)).toEqual(
      expect.arrayContaining(["BEGIN", "COMMIT"]),
    );
  });

  it("equipos: una FK de otra empresa (no existe en la sesión) da 400 y revierte", async () => {
    const res = await http("POST", "/equipos", {
      nombre: "N",
      cliente_id: 1,
      categoria_id: 1,
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "El cliente indicado no existe" });
    const fk = llamadas.find((l) =>
      l.sql.includes("FROM gesnova.clientes WHERE"),
    )!;
    expect(fk.sql).toContain("empresa_id = $2");
    expect(fk.params).toEqual([1, 7]);
    expect(llamadas.map((l) => l.sql)).toContain("ROLLBACK");
    expect(llamadas.some((l) => l.sql.startsWith("INSERT"))).toBe(false);
  });

  it("órdenes: numero no se acepta; el número sale del contador con el prefijo de la empresa", async () => {
    expect(
      (
        await http("POST", "/ordenes", {
          cliente_id: 1,
          descripcion: "D",
          numero: "OT-1",
        })
      ).body,
    ).toEqual({
      error: 'El campo "numero" no está permitido',
    });
    expect(
      (
        await http("POST", "/ordenes", {
          cliente_id: 1,
          descripcion: "D",
          fecha_cierre: "2026-12-01",
        })
      ).status,
    ).toBe(400);

    respuesta = (sql) => {
      if (sql.includes("FROM gesnova.clientes WHERE"))
        return { rows: [{ "?column?": 1 }] };
      if (sql.includes("FROM gesnova.empresas"))
        return { rows: [{ hoy: "2026-12-16", prefijo_ot: "OT-" }] };
      if (sql.includes("gesnova.contadores"))
        return { rows: [{ ultimo: 2475 }] };
      if (sql.startsWith("INSERT INTO gesnova.ordenes_trabajo"))
        return { rows: [{ id: 25 }] };
      if (sql.includes("v_ordenes r"))
        return { rows: [{ id: 25, numero: "OT-2475" }] };
      return { rows: [] };
    };
    const res = await http("POST", "/ordenes", {
      cliente_id: 1,
      descripcion: "D",
      estado: "Completada",
    });
    expect(res.status).toBe(201);
    const sqls = llamadas.map((l) => l.sql);
    const iCont = sqls.findIndex((s) => s.includes("gesnova.contadores"));
    expect(iCont).toBeGreaterThan(sqls.indexOf("BEGIN"));
    expect(iCont).toBeLessThan(
      sqls.findIndex((s) =>
        s.startsWith("INSERT INTO gesnova.ordenes_trabajo"),
      ),
    );
    expect(llamadas[iCont]!.params).toEqual([7, "ordenes"]);
    expect(sqls.some((s) => s.includes("pg_advisory_xact_lock"))).toBe(false);
    const insert = llamadas.find((l) =>
      l.sql.startsWith("INSERT INTO gesnova.ordenes_trabajo"),
    )!;
    expect(insert.params).toContain("OT-2475");
    expect(insert.params.filter((p) => p === "2026-12-16")).toHaveLength(2); // apertura y cierre
  });

  for (const [ruta, cuerpo] of [
    ["productos", { descripcion: "D", stock: 1, precio: 1 }],
    ["equipos", { nombre: "N", cliente_id: 1, categoria_id: 1 }],
  ] as const) {
    it(`${ruta}: codigo no se acepta y el alta lo genera con el contador`, async () => {
      for (const [metodo, sufijo] of [
        ["POST", ""],
        ["PATCH", "/1"],
      ]) {
        const res = await http(metodo!, `/${ruta}${sufijo}`, {
          ...cuerpo,
          codigo: "X",
        });
        expect(res.status).toBe(400);
        expect(res.body).toEqual({
          error: 'El campo "codigo" no está permitido',
        });
      }
      expect(llamadas).toHaveLength(0);

      respuesta = (sql) => {
        if (sql.includes("gesnova.contadores"))
          return { rows: [{ ultimo: 8 }] };
        if (sql.includes("FROM gesnova.clientes WHERE")) return { rows: [{}] };
        if (sql.includes("FROM gesnova.categorias WHERE"))
          return { rows: [{}] };
        if (sql.startsWith(`INSERT INTO gesnova.${ruta}`))
          return { rows: [{ id: 4 }] };
        if (sql.includes(" r\n") || sql.includes(" r "))
          return { rows: [{ id: 4, codigo: "8" }] };
        return { rows: [] };
      };
      const res = await http("POST", `/${ruta}`, cuerpo);
      expect(res.status).toBe(201);
      const cont = llamadas.find((l) => l.sql.includes("gesnova.contadores"))!;
      expect(cont.params).toEqual([7, ruta]);
      const insert = llamadas.find((l) =>
        l.sql.startsWith(`INSERT INTO gesnova.${ruta}`),
      )!;
      expect(insert.sql).toContain("codigo");
      expect(insert.params).toContain("8");
    });
  }

  for (const [ruta, cuerpo, texto] of [
    [
      "productos",
      { descripcion: "D", stock: 1, precio: 1 },
      "Ya existe un producto con ese código, intentá de nuevo",
    ],
    [
      "equipos",
      { nombre: "N", cliente_id: 1, categoria_id: 1 },
      "Ya existe un equipo con ese código, intentá de nuevo",
    ],
  ] as const) {
    it(`${ruta}: código duplicado (23505) da 409 pidiendo intentar de nuevo`, async () => {
      respuesta = (sql) => {
        if (sql.includes("gesnova.contadores")) return { rows: [{ ultimo: 8 }] };
        if (sql.includes("FROM gesnova.clientes WHERE")) return { rows: [{}] };
        if (sql.includes("FROM gesnova.categorias WHERE"))
          return { rows: [{}] };
        if (sql.startsWith(`INSERT INTO gesnova.${ruta}`))
          throw Object.assign(new Error("dup"), { code: "23505" });
        return { rows: [] };
      };
      const res = await http("POST", `/${ruta}`, cuerpo);
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: texto });
    });
  }

  it('rol "Solo lectura": 403 en POST, PATCH y DELETE y 200 en GET', async () => {
    sesion.rol = "Solo lectura";
    for (const [m, p, c] of [
      ["POST", "/clientes", { nombre: "N", contacto: "C", email: "a@b.com" }],
      ["PATCH", "/clientes/1", { nombre: "N" }],
      ["DELETE", "/clientes/1", undefined],
      ["POST", "/ordenes", { cliente_id: 1, descripcion: "D" }],
    ] as const) {
      const res = await http(m, p, c);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: "No tenés permiso para esta acción" });
    }
    expect(llamadas).toHaveLength(0);
    expect((await http("GET", "/clientes")).status).toBe(200);
  });

  it("PATCH /empresa: un rol no Administrador recibe 403 y el Administrador pasa", async () => {
    for (const rol of ["Técnico", "Solo lectura"]) {
      sesion.rol = rol;
      const res = await http("PATCH", "/empresa", { ruc: "123" });
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: "No tenés permiso para esta acción" });
    }
    expect(llamadas).toHaveLength(0);
    sesion.rol = "Administrador";
    respuesta = (sql) =>
      sql.startsWith("UPDATE")
        ? { rows: [{ id: 7 }], rowCount: 1 }
        : { rows: [{ id: 7 }] };
    expect((await http("PATCH", "/empresa", { ruc: "123" })).status).not.toBe(
      403,
    );
  });

  it("órdenes: fecha prevista anterior a la apertura da 400", async () => {
    respuesta = (sql) => {
      if (sql.includes("FROM gesnova.clientes WHERE")) return { rows: [{}] };
      if (sql.includes("FROM gesnova.empresas"))
        return { rows: [{ hoy: "2026-12-16", prefijo_ot: "OT-" }] };
      return { rows: [] };
    };
    const res = await http("POST", "/ordenes", {
      cliente_id: 1,
      descripcion: "D",
      fecha_prevista: "2026-12-01",
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "La fecha prevista no puede ser anterior a la apertura",
    });
  });

  it("un error 23503 al borrar da 409 con el mensaje del módulo", async () => {
    respuesta = (sql) => {
      if (sql.startsWith("DELETE"))
        throw Object.assign(new Error("fk"), { code: "23503" });
      return { rows: [{ id: 1, nombre: "N" }] };
    };
    const res = await http("DELETE", "/clientes/1");
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("No se puede eliminar el cliente");
    expect(Object.keys(res.body)).toEqual(["error"]);
  });

  it("DELETE correcto responde 204 sin cuerpo y filtra por empresa", async () => {
    respuesta = (sql) =>
      sql.startsWith("DELETE")
        ? { rows: [], rowCount: 1 }
        : { rows: [{ id: 1, nombre: "N" }] };
    const res = await http("DELETE", "/clientes/1");
    expect(res.status).toBe(204);
    const del = llamadas.find((l) => l.sql.startsWith("DELETE"))!;
    expect(del.sql).toContain("empresa_id = $2");
    expect(del.params).toEqual([1, 7]);
  });

  it("empresa: PATCH solo escribe sobre la empresa de la sesión; ruc duplicado da 409", async () => {
    respuesta = (sql) => {
      if (sql.startsWith("UPDATE"))
        throw Object.assign(new Error("dup"), { code: "23505" });
      return { rows: [] };
    };
    const res = await http("PATCH", "/empresa", { ruc: "123" });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Ya existe una empresa con ese RUC" });
    expect(llamadas.find((l) => l.sql.startsWith("UPDATE"))!.params[0]).toBe(7);
    expect((await http("PATCH", "/empresa", { moneda: "EUR" })).status).toBe(
      400,
    );
    expect((await http("PATCH", "/empresa", { id: 3 })).status).toBe(400);
  });

  it("dashboard, calendario y reportes validan sus parámetros", async () => {
    expect((await http("GET", "/dashboard?periodo=2d")).status).toBe(400);
    expect((await http("GET", "/calendario")).body).toEqual({
      error: 'El campo "desde" es obligatorio',
    });
    expect(
      (await http("GET", "/calendario?desde=2026-12-10&hasta=2026-12-01"))
        .status,
    ).toBe(400);
    expect(
      (await http("GET", "/calendario?desde=2026-01-01&hasta=2026-12-01")).body
        .error,
    ).toContain("62");
    expect((await http("GET", "/reportes?meses=25")).status).toBe(400);
    expect((await http("GET", "/reportes?meses=abc")).status).toBe(400);
    expect(llamadas).toHaveLength(0);
  });

  it("calendario filtra por la empresa de la sesión", async () => {
    const res = await http(
      "GET",
      "/calendario?desde=2026-12-01&hasta=2026-12-31",
    );
    expect(res.status).toBe(200);
    expect(llamadas[0]!.sql).toContain("empresa_id = $1");
    expect(llamadas[0]!.params).toEqual([7, "2026-12-01", "2026-12-31"]);
  });

  it("dashboard devuelve la forma de la guía con los 5 estados y todas las consultas con la empresa", async () => {
    respuesta = (sql) => {
      if (sql.includes("AS hoy"))
        return { rows: [{ hoy: "2026-12-16", prefijo_ot: "OT-" }] };
      if (sql.includes("AS total_clientes"))
        return {
          rows: [
            {
              total_clientes: 10,
              clientes_inicio: 8,
              ot_pendientes: 3,
              ot_atrasadas: 1,
              mantenimientos_programados: 2,
              servicios: 4,
              ingresos: 400,
              servicios_previos: 0,
              ingresos_previos: 0,
            },
          ],
        };
      if (sql.includes("COUNT(*) AS total,"))
        return { rows: [{ total: 16, completadas: 4 }] };
      if (sql.includes("GROUP BY estado"))
        return { rows: [{ estado: "Abierta", total: 2 }] };
      return { rows: [] };
    };
    const res = await http("GET", "/dashboard?periodo=7d");
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual([
      "kpis",
      "variacion",
      "mensual",
      "ordenes_por_estado",
      "ultimas_ordenes",
      "proximos_mantenimientos",
      "rendimiento_tecnicos",
      "actividad_reciente",
      "tareas",
    ]);
    expect(res.body.variacion).toEqual({
      servicios_realizados: null,
      ingresos_periodo: null,
      total_clientes: 25,
    });
    expect(res.body.ordenes_por_estado).toHaveLength(5);
    expect(res.body.ordenes_por_estado[0]).toEqual({
      estado: "Abierta",
      total: 2,
    });
    for (const l of llamadas) expect(l.params[0]).toBe(7);
  });

  it("reportes calcula tasa y ticket y usa meses=12 por defecto", async () => {
    respuesta = (sql) => {
      if (sql.includes("AS hoy"))
        return { rows: [{ hoy: "2026-12-16", prefijo_ot: "OT-" }] };
      if (sql.includes("AS totales"))
        return { rows: [{ totales: 24, completadas: 6, facturado: 3450000 }] };
      return { rows: [] };
    };
    const res = await http("GET", "/reportes");
    expect(res.body.kpis).toEqual({
      ordenes_totales: 24,
      completadas: 6,
      tasa_completitud: 25,
      facturado: 3450000,
      ticket_promedio: 575000,
    });
    const serie = llamadas.find((l) => l.sql.includes("generate_series"))!;
    expect(serie.params).toEqual([7, "2026-12-16", 12]);
  });
});
