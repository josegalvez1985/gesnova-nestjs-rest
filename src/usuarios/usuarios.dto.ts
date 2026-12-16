import { Transform } from "class-transformer";
import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { PASSWORD_MESSAGE } from "../auth/dto/auth.dto";

const trim = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

const NOMBRE = "El nombre es obligatorio y debe tener hasta 150 caracteres";
const USERNAME = "El usuario debe tener entre 3 y 50 caracteres, sin espacios ni @";
const ROL = "El rol es obligatorio";

export class CrearUsuarioDto {
  @Transform(trim)
  @IsString({ message: NOMBRE })
  @Length(1, 150, { message: NOMBRE })
  nombre!: string;

  @Transform(trim)
  @IsString({ message: "El usuario es obligatorio" })
  @Matches(/^[^\s@]{3,50}$/, { message: USERNAME })
  username!: string;

  @Transform(trim)
  @IsEmail({}, { message: "Ingresá un correo válido" })
  @MaxLength(150, { message: "El correo debe tener hasta 150 caracteres" })
  email!: string;

  @IsInt({ message: ROL })
  @Min(1, { message: ROL })
  rol_id!: number;

  @IsString({ message: PASSWORD_MESSAGE })
  @MinLength(8, { message: PASSWORD_MESSAGE })
  @MaxLength(100, { message: PASSWORD_MESSAGE })
  @Matches(/[A-Za-z]/, { message: PASSWORD_MESSAGE })
  @Matches(/\d/, { message: PASSWORD_MESSAGE })
  clave!: string;
}

export class EditarUsuarioDto {
  @IsOptional()
  @Transform(trim)
  @IsString({ message: NOMBRE })
  @Length(1, 150, { message: NOMBRE })
  nombre?: string;

  @IsOptional()
  @Transform(trim)
  @IsString({ message: "El usuario es obligatorio" })
  @Matches(/^[^\s@]{3,50}$/, { message: USERNAME })
  username?: string;

  @IsOptional()
  @Transform(trim)
  @IsEmail({}, { message: "Ingresá un correo válido" })
  @MaxLength(150, { message: "El correo debe tener hasta 150 caracteres" })
  email?: string;

  @IsOptional()
  @IsInt({ message: ROL })
  @Min(1, { message: ROL })
  rol_id?: number;

  @IsOptional()
  @IsIn(["Activo", "Suspendido"], {
    message: 'El estado debe ser "Activo" o "Suspendido"',
  })
  estado?: "Activo" | "Suspendido";
}

export class RestablecerClaveDto {
  @IsString({ message: PASSWORD_MESSAGE })
  @MinLength(8, { message: PASSWORD_MESSAGE })
  @MaxLength(100, { message: PASSWORD_MESSAGE })
  @Matches(/[A-Za-z]/, { message: PASSWORD_MESSAGE })
  @Matches(/\d/, { message: PASSWORD_MESSAGE })
  clave_nueva!: string;
}
