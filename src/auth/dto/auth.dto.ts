import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";

const trimString = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

export const PASSWORD_MESSAGE =
  "La contraseña debe tener entre 8 y 100 caracteres, con letras y números";

export class RegisterDto {
  @Transform(trimString)
  @IsString({
    message:
      "El nombre de la empresa es obligatorio y debe tener hasta 150 caracteres",
  })
  @Length(1, 150, {
    message:
      "El nombre de la empresa es obligatorio y debe tener hasta 150 caracteres",
  })
  empresa!: string;

  @Transform(trimString)
  @IsOptional()
  @IsString({ message: "El RUC debe ser texto de hasta 30 caracteres" })
  @MaxLength(30, { message: "El RUC debe tener hasta 30 caracteres" })
  ruc?: string;

  @IsIn(["PYG", "USD", "ARS"], { message: "Moneda no válida" })
  moneda!: "PYG" | "USD" | "ARS";

  @IsIn(
    [
      "America/Asuncion",
      "America/Argentina/Buenos_Aires",
      "America/Sao_Paulo",
    ],
    { message: "Zona horaria no válida" },
  )
  zona_horaria!:
    "America/Asuncion" | "America/Argentina/Buenos_Aires" | "America/Sao_Paulo";

  @Transform(trimString)
  @IsString({
    message: "El nombre es obligatorio y debe tener hasta 150 caracteres",
  })
  @Length(1, 150, {
    message: "El nombre es obligatorio y debe tener hasta 150 caracteres",
  })
  nombre!: string;

  @Transform(trimString)
  @IsString({ message: "El usuario es obligatorio" })
  @Matches(/^[^\s@]{3,50}$/, {
    message: "El usuario debe tener entre 3 y 50 caracteres, sin espacios ni @",
  })
  username!: string;

  @Transform(trimString)
  @IsEmail({}, { message: "Ingresá un correo válido" })
  @MaxLength(150, { message: "El correo debe tener hasta 150 caracteres" })
  email!: string;

  @IsString({ message: PASSWORD_MESSAGE })
  @MinLength(8, { message: PASSWORD_MESSAGE })
  @MaxLength(100, { message: PASSWORD_MESSAGE })
  @Matches(/[A-Za-z]/, { message: PASSWORD_MESSAGE })
  @Matches(/\d/, { message: PASSWORD_MESSAGE })
  clave!: string;
}

export class LoginDto {
  @Transform(trimString)
  @IsString({
    message: "El usuario es obligatorio y debe tener hasta 100 caracteres",
  })
  @Length(1, 100, {
    message: "El usuario es obligatorio y debe tener hasta 100 caracteres",
  })
  usuario!: string;

  @IsString({
    message: "La contraseña es obligatoria y debe tener hasta 100 caracteres",
  })
  @Length(1, 100, {
    message: "La contraseña es obligatoria y debe tener hasta 100 caracteres",
  })
  clave!: string;

  @IsBoolean({ message: "El campo recordar debe ser verdadero o falso" })
  recordar!: boolean;
}

export class CambiarClaveDto {
  @IsString({ message: "La clave actual es obligatoria" })
  @Length(1, 100, { message: "La clave actual es obligatoria" })
  clave_actual!: string;

  @IsString({ message: PASSWORD_MESSAGE })
  @MinLength(8, { message: PASSWORD_MESSAGE })
  @MaxLength(100, { message: PASSWORD_MESSAGE })
  @Matches(/[A-Za-z]/, { message: PASSWORD_MESSAGE })
  @Matches(/\d/, { message: PASSWORD_MESSAGE })
  clave_nueva!: string;
}
