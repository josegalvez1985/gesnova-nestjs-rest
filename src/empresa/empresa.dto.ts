import { Campo, crearDto, entero, lista, texto } from "../common/campos";

// Sin POST ni DELETE: la empresa se crea en /auth/registro. Todo es opcional en PATCH.
export const EMPRESA_CAMPOS: Record<string, Campo> = {
  nombre_comercial: texto(150),
  razon_social: texto(150, { nullable: true }),
  ruc: texto(30, { nullable: true }),
  telefono: texto(40, { nullable: true }),
  email: texto(150, { nullable: true, email: true }),
  direccion: texto(250, { nullable: true }),
  moneda: lista(["PYG", "USD", "ARS"]),
  zona_horaria: lista([
    "America/Asuncion",
    "America/Argentina/Buenos_Aires",
    "America/Sao_Paulo",
  ]),
  prefijo_ot: texto(10),
  dias_alerta: entero(0, 9999),
};

export class EditarEmpresaDto extends crearDto(EMPRESA_CAMPOS, "editar") {}
