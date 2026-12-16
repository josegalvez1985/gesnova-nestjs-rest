import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { AllExceptionsFilter } from "./all-exceptions.filter";

describe("AllExceptionsFilter", () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  const run = (exception: unknown) => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status, json, headersSent: false }),
      }),
    } as any;
    new AllExceptionsFilter().catch(exception, host);
    return { status: status.mock.calls[0][0], body: json.mock.calls[0][0] };
  };


  it("respeta { error } propio con su status", () => {
    expect(
      run(new UnauthorizedException({ error: "Sesión vencida" })),
    ).toEqual({ status: 401, body: { error: "Sesión vencida" } });
    expect(
      run(new ConflictException({ error: "Ya existe" })),
    ).toEqual({ status: 409, body: { error: "Ya existe" } });
    expect(
      run(new BadRequestException({ error: 'El campo "x" es obligatorio' })),
    ).toEqual({ status: 400, body: { error: 'El campo "x" es obligatorio' } });
  });

  it("reemplaza el formato Nest por defecto (sin statusCode)", () => {
    expect(run(new NotFoundException("Cannot GET /api/x"))).toEqual({
      status: 404,
      body: { error: "No se encontró el recurso" },
    });
    expect(run(new ForbiddenException())).toEqual({
      status: 403,
      body: { error: "No tenés permiso para esta acción" },
    });
  });

  it("usa message cuando no hay error ni statusCode (db/health)", () => {
    expect(
      run(
        new ServiceUnavailableException({
          status: "disconnected",
          message: "No se pudo conectar con PostgreSQL",
        }),
      ),
    ).toEqual({
      status: 503,
      body: { error: "No se pudo conectar con PostgreSQL" },
    });
  });

  it("JSON malformado (BadRequestException que arma Nest) responde 400 en español", () => {
    expect(
      run(new BadRequestException("Expected property name or '}' in JSON at position 1")),
    ).toEqual({ status: 400, body: { error: "El JSON enviado no es válido" } });
  });

  it("503 se registra como warn de una línea, sin stack ni error", () => {
    const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const error = jest.spyOn(Logger.prototype, "error").mockClear();
    run(new ServiceUnavailableException({ message: "No se pudo conectar con PostgreSQL" }));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("traduce JSON malformado del body-parser a 400", () => {
    const err = Object.assign(new SyntaxError("Unexpected token"), {
      status: 400,
      type: "entity.parse.failed",
    });
    expect(run(err)).toEqual({
      status: 400,
      body: { error: "El JSON enviado no es válido" },
    });
  });

  it("traduce errores de pg no capturados sin filtrar el mensaje crudo", () => {
    const pgErr = Object.assign(
      new Error('update or delete on table "clientes" violates foreign key'),
      { code: "23503" },
    );
    const { status, body } = run(pgErr);
    expect(status).toBe(409);
    expect(JSON.stringify(body)).not.toContain("clientes");
    expect(Object.keys(body)).toEqual(["error"]);
  });

  it("responde 500 genérico ante errores inesperados o pg sin mapear", () => {
    const generic = { status: 500, body: { error: "Ocurrió un error, intentá de nuevo" } };
    expect(run(new Error("boom con secreto"))).toEqual(generic);
    expect(
      run(Object.assign(new Error('relation "x" does not exist'), { code: "42P01" })),
    ).toEqual(generic);
  });
});
