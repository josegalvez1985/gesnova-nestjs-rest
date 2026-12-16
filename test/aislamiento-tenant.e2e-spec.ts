/**
 * Plantilla e2e de aislamiento multi-tenant (guía, sección 8.2).
 *
 * REQUIERE una base de PRUEBAS real (con el esquema y los seeds cargados).
 * Se omite salvo que TEST_DATABASE_URL apunte a localhost/127.0.0.1/::1 (o a un
 * host remoto con E2E_PERMITIR_REMOTO=1), y aun así se niega a
 * correr si su host coincide con el de DATABASE_URL (entorno o .env, producción).
 * Crea empresas y usuarios reales: nunca apuntarla a Neon de producción.
 *
 *   TEST_DATABASE_URL=postgres://... npm run test:e2e
 *
 * Para cada módulo nuevo, agregar una entrada a RECURSOS.
 */
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { readFileSync } from "fs";
import { resolve } from "path";

type Recurso = {
  nombre: string;
  ruta: string; // p. ej. "/clientes"
  /** Cuerpo válido de POST; recibe los ids de los registros padre de la empresa A. */
  crear: (padres: Record<string, number>) => Record<string, unknown>;
  /** Cuerpo válido de PATCH. */
  editar: Record<string, unknown>;
  /** FK del body -> ruta del recurso padre, p. ej. { cliente_id: "/clientes" }. */
  fks?: Record<string, { ruta: string; crear: Record<string, unknown> }>;
};

// Pendientes de agregar: tecnicos, mantenimientos y actividades (requieren categoria_id/padres sembrados).
const cli = {
  ruta: "/clientes",
  crear: { nombre: "Cliente fk", contacto: "X", email: "fk@x.com" },
};
const cat = { ruta: "/categorias", crear: {} };
const RECURSOS: Recurso[] = [
  {
    nombre: "clientes",
    ruta: "/clientes",
    crear: () => ({ nombre: "Cliente A", contacto: "X", email: "a@x.com" }),
    editar: { nombre: "Cambiado" },
  },
  {
    nombre: "sucursales",
    ruta: "/sucursales",
    crear: () => ({ nombre: "Suc A", ciudad: "Asunción" }),
    editar: { nombre: "Cambiada" },
  },
  {
    nombre: "servicios",
    ruta: "/servicios",
    crear: () => ({ nombre: "Serv A", categoria_id: 1, precio: 100 }),
    editar: { nombre: "Cambiado" },
  },
  {
    nombre: "proveedores",
    ruta: "/proveedores",
    crear: () => ({ nombre: "Prov A", categoria_id: 1 }),
    editar: { nombre: "Cambiado" },
  },
  {
    nombre: "productos",
    ruta: "/productos",
    crear: () => ({
      codigo: "PA-" + sufijoGlobal,
      descripcion: "Prod A",
      stock: 1,
      precio: 1,
    }),
    editar: { descripcion: "Cambiado" },
  },
  {
    nombre: "equipos",
    ruta: "/equipos",
    crear: (p) => ({
      codigo: "EA-" + sufijoGlobal,
      nombre: "Equipo A",
      cliente_id: p.cliente_id,
      categoria_id: 1,
    }),
    editar: { nombre: "Cambiado" },
    fks: { cliente_id: cli },
  },
  {
    nombre: "ordenes",
    ruta: "/ordenes",
    crear: (p) => ({ cliente_id: p.cliente_id, descripcion: "Orden A" }),
    editar: { descripcion: "Cambiada" },
    fks: { cliente_id: cli },
  },
];
void cat;

const sufijoGlobal = Date.now().toString(36);
const URL_PRUEBAS = process.env.TEST_DATABASE_URL;

const hostDe = (url?: string): string | null => {
  try {
    return url
      ? new URL(url).hostname.replace(/^\[|\]$/g, "").toLowerCase()
      : null;
  } catch {
    return null;
  }
};

/** Host de la DATABASE_URL de .env (Jest no carga .env solo): parseo simple de la línea. */
const hostDeEnv = (): string | null => {
  try {
    const texto = readFileSync(resolve(__dirname, "..", ".env"), "utf8");
    const linea = texto.match(/^\s*DATABASE_URL\s*=\s*(.*)$/m);
    const valor = linea?.[1].trim().replace(/^["']|["']$/g, "");
    return hostDe(valor);
  } catch {
    return null;
  }
};

const decidir = (): { habilitado: boolean; motivo?: string } => {
  if (!URL_PRUEBAS) {
    return { habilitado: false, motivo: "TEST_DATABASE_URL no está definida" };
  }
  const host = hostDe(URL_PRUEBAS);
  if (!host) {
    return {
      habilitado: false,
      motivo: "TEST_DATABASE_URL no es una URL válida",
    };
  }
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  if (!local && process.env.E2E_PERMITIR_REMOTO !== "1") {
    return {
      habilitado: false,
      motivo: `host remoto "${host}": definir E2E_PERMITIR_REMOTO=1 solo si es una base de pruebas`,
    };
  }
  const hosts = [hostDe(process.env.DATABASE_URL), hostDeEnv()];
  if (hosts.includes(host)) {
    return {
      habilitado: false,
      motivo: `el host "${host}" coincide con DATABASE_URL (producción): se niega a correr`,
    };
  }
  return { habilitado: true };
};

const { habilitado, motivo } = decidir();
if (!habilitado) {
  console.warn(`[e2e aislamiento] omitido: ${motivo}`);
}
const describeDb = habilitado ? describe : describe.skip;

describeDb("Aislamiento multi-tenant", () => {
  let app: INestApplication;
  let base: string;
  const sufijo = Date.now().toString(36);

  const http = async (
    metodo: string,
    ruta: string,
    token?: string,
    cuerpo?: unknown,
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

  const crearEmpresa = async (clave: "a" | "b") => {
    const username = `t${clave}${sufijo}`;
    const registro = await http("POST", "/auth/registro", undefined, {
      empresa: `Empresa ${clave} ${sufijo}`,
      moneda: "PYG",
      zona_horaria: "America/Asuncion",
      nombre: `Admin ${clave}`,
      username,
      email: `${username}@prueba.test`,
      clave: "ClavePrueba123",
    });
    expect(registro.status).toBe(201);
    const login = await http("POST", "/auth/login", undefined, {
      usuario: username,
      clave: "ClavePrueba123",
    });
    expect(login.status).toBe(200);
    return login.body.token as string;
  };

  let tokenA: string;
  let tokenB: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_PRUEBAS;
    // Import tardío: el módulo lee la configuración al cargarse.
    const { AppModule } = await import("../src/app.module");
    const { configureApp } = await import("../src/app.setup");
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0);
    base = (await app.getUrl()).replace("[::1]", "localhost");
    tokenA = await crearEmpresa("a");
    tokenB = await crearEmpresa("b");
  });

  afterAll(async () => {
    await app?.close();
  });

  it("rutas protegidas sin token responden 401 con { error }", async () => {
    const res = await http("GET", "/auth/yo");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Sesión no iniciada" });
  });

  it("ruta inexistente responde 404 con { error }", async () => {
    const res = await http("GET", "/no-existe", tokenA);
    expect(res.status).toBe(404);
    expect(Object.keys(res.body)).toEqual(["error"]);
  });

  for (const r of RECURSOS)
    describe(r.nombre, () => {
      let idA: number;

      beforeAll(async () => {
        const padres: Record<string, number> = {};
        for (const [campo, fk] of Object.entries(r.fks ?? {})) {
          const padre = await http("POST", fk.ruta, tokenA, fk.crear);
          expect(padre.status).toBe(201);
          padres[campo] = padre.body.id;
        }
        const creado = await http("POST", r.ruta, tokenA, r.crear(padres));
        expect(creado.status).toBe(201);
        idA = creado.body.id;
      });

      it("B no ve el registro de A en el listado", async () => {
        const res = await http("GET", r.ruta, tokenB);
        expect(res.status).toBe(200);
        expect(res.body.map((x: { id: number }) => x.id)).not.toContain(idA);
      });

      it("B recibe 404 en GET, PATCH y DELETE del id de A", async () => {
        expect((await http("GET", `${r.ruta}/${idA}`, tokenB)).status).toBe(
          404,
        );
        expect(
          (await http("PATCH", `${r.ruta}/${idA}`, tokenB, r.editar)).status,
        ).toBe(404);
        expect((await http("DELETE", `${r.ruta}/${idA}`, tokenB)).status).toBe(
          404,
        );
      });

      it("el registro de A sigue existiendo y sin cambios", async () => {
        const res = await http("GET", `${r.ruta}/${idA}`, tokenA);
        expect(res.status).toBe(200);
        for (const [campo, valor] of Object.entries(r.editar)) {
          expect(res.body[campo]).not.toEqual(valor);
        }
      });

      it("POST con empresa_id en el cuerpo responde 400", async () => {
        const res = await http("POST", r.ruta, tokenB, {
          ...r.crear({}),
          empresa_id: 1,
        });
        expect(res.status).toBe(400);
        expect(res.body).toEqual({
          error: 'El campo "empresa_id" no está permitido',
        });
      });

      it("POST con una FK de la empresa A desde B responde 400", async () => {
        for (const campo of Object.keys(r.fks ?? {})) {
          const padres: Record<string, number> = {};
          const padreA = await http(
            "POST",
            r.fks![campo].ruta,
            tokenA,
            r.fks![campo].crear,
          );
          padres[campo] = padreA.body.id;
          const res = await http("POST", r.ruta, tokenB, r.crear(padres));
          expect(res.status).toBe(400);
        }
      });
    });
});
