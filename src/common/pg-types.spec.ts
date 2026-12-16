import { types } from "pg";
import "../database/pg-types";
import { registrarBitacora } from "./bitacora";

describe("parseo de numéricos", () => {
  it("BIGINT y NUMERIC salen como number", () => {
    expect(types.getTypeParser(20)("42")).toBe(42);
    expect(types.getTypeParser(1700)("1234.50")).toBe(1234.5);
  });

  it("DATE sale como string YYYY-MM-DD, sin pasar por Date", () => {
    expect(types.getTypeParser(1082)("2026-12-01")).toBe("2026-12-01");
  });
});

describe("registrarBitacora", () => {
  it("inserta con parámetros y recorta a 300", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    await registrarBitacora({ query } as any, {
      empresaId: 1,
      usuarioId: null,
      descripcion: "x".repeat(400),
      tono: "warning",
    });
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain("$4");
    expect(params[0]).toBe(1);
    expect(params[1]).toBeNull();
    expect(params[2]).toHaveLength(300);
    expect(params[3]).toBe("warning");
  });

  it("rechaza un tono inválido", async () => {
    await expect(
      registrarBitacora({ query: jest.fn() } as any, {
        empresaId: 1,
        usuarioId: 1,
        descripcion: "x",
        tono: "rojo" as any,
      }),
    ).rejects.toThrow();
  });
});
