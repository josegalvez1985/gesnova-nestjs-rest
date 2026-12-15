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

export class RegisterDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 150)
  empresa!: string;

  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(30)
  ruc?: string;

  @IsIn(["PYG", "USD", "ARS"])
  moneda!: "PYG" | "USD" | "ARS";

  @IsIn([
    "America/Asuncion",
    "America/Argentina/Buenos_Aires",
    "America/Sao_Paulo",
  ])
  zona_horaria!:
    "America/Asuncion" | "America/Argentina/Buenos_Aires" | "America/Sao_Paulo";

  @Transform(trimString)
  @IsString()
  @Length(1, 150)
  nombre!: string;

  @Transform(trimString)
  @IsString()
  @Matches(/^[^\s@]{3,50}$/, {
    message: "El usuario debe tener entre 3 y 50 caracteres, sin espacios ni @",
  })
  username!: string;

  @Transform(trimString)
  @IsEmail({}, { message: "Ingresá un correo válido" })
  @MaxLength(150)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(100)
  @Matches(/[A-Za-z]/, {
    message:
      "La contraseña debe tener entre 8 y 100 caracteres, con letras y números",
  })
  @Matches(/\d/, {
    message:
      "La contraseña debe tener entre 8 y 100 caracteres, con letras y números",
  })
  clave!: string;
}

export class LoginDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 100)
  usuario!: string;

  @IsString()
  @Length(1, 100)
  clave!: string;

  @IsBoolean()
  recordar!: boolean;
}
