import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  ALLOW_INCOMPLETE_KEY,
  AllowIncompleteUser,
  IS_PUBLIC_KEY,
  Public,
  ROLES_KEY,
} from "../common/decorators";
import { AuthGuard } from "./auth.guard";
import { AuthService, SessionUser } from "./auth.service";
import { RolesGuard } from "./roles.guard";

const user = (over: Partial<SessionUser> = {}): SessionUser => ({
  sesion_id: 10,
  usuario_id: 1,
  empresa_id: 7,
  rol: "Administrador",
  rol_id: 1,
  nombre: "Ana",
  username: "ana",
  email: "ana@x.com",
  empresa: "Acme",
  cambiar_clave: false,
  ...over,
});

const ctx = (request: any) =>
  ({
    getHandler: () => "handler",
    getClass: () => "class",
    switchToHttp: () => ({ getRequest: () => request }),
  }) as any;

const reflectorWith = (meta: Record<string, unknown>) =>
  ({
    get: (key: string) => meta[key],
    getAllAndOverride: (key: string) => meta[key],
  }) as unknown as Reflector;

describe("AuthGuard", () => {
  it("deja pasar rutas @Public sin validar sesión", async () => {
    const auth = { validateSession: jest.fn() } as unknown as AuthService;
    const guard = new AuthGuard(reflectorWith({ [IS_PUBLIC_KEY]: true }), auth);
    await expect(guard.canActivate(ctx({ headers: {} }))).resolves.toBe(true);
    expect(auth.validateSession).not.toHaveBeenCalled();
  });

  it("sin token responde 401 (lo decide validateSession)", async () => {
    const auth = {
      validateSession: jest
        .fn()
        .mockRejectedValue(new UnauthorizedException({ error: "Sesión no iniciada" })),
    } as unknown as AuthService;
    const guard = new AuthGuard(reflectorWith({}), auth);
    await expect(guard.canActivate(ctx({ headers: {} }))).rejects.toThrow(UnauthorizedException);
    expect(auth.validateSession).toHaveBeenCalledWith(undefined);
  });

  it("con token válido deja el usuario en request.usuario", async () => {
    const u = user();
    const auth = { validateSession: jest.fn().mockResolvedValue(u) } as unknown as AuthService;
    const request: any = { headers: { "x-gesnova-token": "abc" } };
    await expect(new AuthGuard(reflectorWith({}), auth).canActivate(ctx(request))).resolves.toBe(true);
    expect(auth.validateSession).toHaveBeenCalledWith("abc");
    expect(request.usuario).toBe(u);
  });
});

describe("RolesGuard", () => {
  const run = (meta: Record<string, unknown>, usuario?: SessionUser) =>
    new RolesGuard(reflectorWith(meta)).canActivate(ctx({ usuario }));

  it("deja pasar rutas @Public", () => {
    expect(run({ [IS_PUBLIC_KEY]: true })).toBe(true);
  });

  it("sin usuario en la petición niega (nunca abre por defecto)", () => {
    expect(() => run({})).toThrow(ForbiddenException);
  });

  it("usuario sin rol: 403 con el mensaje de 1.9", () => {
    try {
      run({}, user({ rol: null, rol_id: null }));
      fail("debía lanzar");
    } catch (e) {
      expect((e as ForbiddenException).getResponse()).toEqual({
        error:
          "Tu usuario todavía no tiene un rol asignado. Pedile a un administrador de tu empresa que te lo asigne.",
      });
    }
  });

  it("usuario sin rol pasa en rutas @AllowIncompleteUser (/auth/yo)", () => {
    expect(run({ [ALLOW_INCOMPLETE_KEY]: true }, user({ rol: null, rol_id: null }))).toBe(true);
  });

  it("cambio de clave pendiente: 403, antes que el chequeo de rol", () => {
    try {
      run({}, user({ cambiar_clave: true, rol: null, rol_id: null }));
      fail("debía lanzar");
    } catch (e) {
      expect((e as ForbiddenException).getResponse()).toEqual({
        error: "Tenés que cambiar tu contraseña antes de continuar",
      });
    }
    expect(run({ [ALLOW_INCOMPLETE_KEY]: true }, user({ cambiar_clave: true }))).toBe(true);
  });

  it("@Roles: rol permitido pasa, otro recibe 403 con mensaje fijo", () => {
    const meta = { [ROLES_KEY]: ["Administrador"] };
    expect(run(meta, user())).toBe(true);
    try {
      run(meta, user({ rol: "Solo lectura" }));
      fail("debía lanzar");
    } catch (e) {
      expect((e as ForbiddenException).getResponse()).toEqual({
        error: "No tenés permiso para esta acción",
      });
    }
  });

  it('"Solo lectura": GET/HEAD/OPTIONS pasan; POST/PATCH/PUT/DELETE dan 403', () => {
    const lectura = user({ rol: "Solo lectura" });
    const con = (method: string, u = lectura) =>
      new RolesGuard(reflectorWith({})).canActivate(ctx({ usuario: u, method }));
    for (const m of ["GET", "HEAD", "OPTIONS"]) expect(con(m)).toBe(true);
    for (const m of ["POST", "PATCH", "PUT", "DELETE"]) {
      expect(() => con(m)).toThrow(ForbiddenException);
    }
    expect(con("POST", user({ rol: "Técnico" }))).toBe(true);
    // @Public y @AllowIncompleteUser no se ven afectados
    expect(
      new RolesGuard(reflectorWith({ [IS_PUBLIC_KEY]: true })).canActivate(
        ctx({ usuario: lectura, method: "POST" }),
      ),
    ).toBe(true);
    expect(
      new RolesGuard(reflectorWith({ [ALLOW_INCOMPLETE_KEY]: true })).canActivate(
        ctx({ usuario: lectura, method: "POST" }),
      ),
    ).toBe(true);
  });

  it("sin @Roles cualquier rol asignado pasa", () => {
    expect(run({}, user({ rol: "Técnico" }))).toBe(true);
  });
});

describe("@Public y @AllowIncompleteUser solo de método", () => {
  it("no compilan en una clase", () => {
    // @ts-expect-error Public es MethodDecorator
    @Public()
    class A {}
    // @ts-expect-error AllowIncompleteUser es MethodDecorator
    @AllowIncompleteUser()
    class B {}
    expect([A, B]).toHaveLength(2);
  });

  it("los guards leen del handler, no de la clase", () => {
    const reflector = {
      get: jest.fn().mockReturnValue(undefined),
      getAllAndOverride: jest.fn().mockReturnValue(true),
    } as unknown as Reflector;
    const auth = { validateSession: jest.fn().mockResolvedValue(user()) } as unknown as AuthService;
    new AuthGuard(reflector, auth).canActivate(ctx({ headers: {} }));
    expect(reflector.get).toHaveBeenCalledWith(IS_PUBLIC_KEY, "handler");
    expect(auth.validateSession).toHaveBeenCalled(); // @Public de clase no abre
  });
});
