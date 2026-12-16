import { translatePgError } from "./pg-errors";

describe("translatePgError", () => {
  const pg = (code: string) => Object.assign(new Error("crudo"), { code });

  it.each([
    ["23503", 409],
    ["23505", 409],
    ["23514", 400],
    ["22P02", 400],
    ["22007", 400],
  ])("mapea %s a %i con mensaje por defecto en español", (code, status) => {
    const ex = translatePgError(pg(code))!;
    expect(ex.getStatus()).toBe(status);
    const { error } = ex.getResponse() as { error: string };
    expect(error).toBeTruthy();
    expect(error).not.toContain("crudo");
  });

  it("usa el mensaje del módulo si se pasa", () => {
    const ex = translatePgError(pg("23503"), { "23503": "No se puede eliminar el cliente" })!;
    expect(ex.getResponse()).toEqual({ error: "No se puede eliminar el cliente" });
  });

  it("devuelve null si no es un error mapeado", () => {
    expect(translatePgError(pg("42P01"))).toBeNull();
    expect(translatePgError(new Error("x"))).toBeNull();
    expect(translatePgError(null)).toBeNull();
  });
});
