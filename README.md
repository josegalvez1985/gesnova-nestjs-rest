# Gesnova API — NestJS + PostgreSQL

Backend REST de Gesnova desarrollado con **NestJS 11, TypeScript y Node.js**.
Se conecta a PostgreSQL en Neon y actualmente implementa registro, login,
validación de sesión y logout.

## Estado actual

Actualizado el 16/12/2026.

- Backend: NestJS 11 + TypeScript.
- Base de datos: PostgreSQL en Neon, proyecto `gesnova`, esquema `gesnova`.
- Autenticación: registro, login, perfil y logout. Los usuarios suspendidos se
  desconectan y no pueden iniciar sesión.
- Contraseñas: bcrypt con 12 rondas.
- Sesiones: token aleatorio en `X-Gesnova-Token`; solo se guarda su SHA-256.
- Frontend compatible: usa `/api` y `X-Gesnova-Token`.
- Pendiente: autorización por rol y aislamiento por empresa, cambio de contraseña,
  recuperación, módulos CRUD de negocio, `eslint.config.js`, despliegue en Render
  y `api.gesnova.org`. Ver [Próximos pasos](#próximos-pasos).

## Requisitos

- Node.js 20 o superior.
- npm.
- Una base PostgreSQL en Neon.

## 1. Instalar dependencias

```bash
npm install
```

## 2. Configurar variables

Copiar `.env.example` como `.env` y completar `DATABASE_URL` con la cadena que proporciona Neon en **Neon Console → proyecto → Connect**.

Ejemplo de formato:

```env
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://usuario:contraseña@host/base?sslmode=verify-full
CORS_ORIGINS=http://localhost:5173,http://localhost:8080
```

No subir `.env` a GitHub. El archivo `.env` está excluido mediante `.gitignore`.

Si `DATABASE_URL` está vacía o no existe, la API arranca igual y muestra un
warning en consola. Los endpoints que consultan la base no podrán conectarse a
Neon hasta configurarla.

## 3. Ejecutar en desarrollo

```bash
npm run start:dev
```

La API queda disponible en:

- `GET http://localhost:3000/api/health` — comprueba que NestJS está activo.
- `GET http://localhost:3000/api/db/health` — comprueba la conexión con PostgreSQL.
- `POST http://localhost:3000/api/auth/registro` — crea una empresa y su administrador. Responde 201 `{ "email": "..." }`; no inicia sesión ni devuelve token. Para obtener el token, llamar a `auth/login`.
- `POST http://localhost:3000/api/auth/login` — verifica la contraseña y crea una sesión.
- `GET http://localhost:3000/api/auth/yo` — devuelve el perfil asociado al token.
- `POST http://localhost:3000/api/auth/logout` — elimina la sesión actual.

Ejemplo de registro:

```json
{
  "empresa": "Servicios Técnicos S.A.",
  "ruc": "80012345-6",
  "moneda": "PYG",
  "zona_horaria": "America/Asuncion",
  "nombre": "Ana Pérez",
  "username": "ana",
  "email": "ana@empresa.com",
  "clave": "ClaveSegura123"
}
```

Ejemplo de login:

```json
{
  "usuario": "ana",
  "clave": "ClaveSegura123",
  "recordar": false
}
```

El login devuelve `token`, `vence_en` y `usuario`. Para `auth/yo` y `auth/logout`,
enviar el token en el header `X-Gesnova-Token`.

### Contrato de errores

Los errores 400 (validación), 401 y 409 responden `{ "error": "mensaje en español" }` con el
status HTTP correspondiente. El frontend muestra `error` tal cual.

| Status | Cuándo | Ejemplos de `error` |
| --- | --- | --- |
| 400 | Datos no válidos (DTO) | `"La contraseña debe tener entre 8 y 100 caracteres, con letras y números"`, `"El campo \"rol\" no está permitido"` |
| 401 | Sesión no iniciada | `"Sesión no iniciada"` (falta `X-Gesnova-Token`) |
| 401 | Sesión vencida o cerrada | `"Sesión vencida"` (token inexistente, vencido o borrado con logout) |
| 401 | Credenciales | `"Usuario o contraseña incorrectos"`; tras 5 fallos, `"Ingreso bloqueado por 5 intentos fallidos. Probá de nuevo en 15 minutos."` |
| 401 | Usuario suspendido | `"Tu cuenta está suspendida. Comunicate con el administrador de tu empresa."` |
| 409 | Duplicados | `"Ya existe una empresa con ese RUC"`, `"Ese nombre de usuario ya está en uso"`, `"Ya existe una cuenta con ese correo"` |

Otras respuestas de error no usan el formato `{ error }`:

| Status | Cuándo | Formato |
| --- | --- | --- |
| 400 | JSON del cuerpo malformado (lo genera el parser de Nest antes de `ValidationPipe`; pendiente de unificar) | `{ "message": "...", "error": "Bad Request", "statusCode": 400 }` |
| 404 | Ruta inexistente | `{ "message": "Cannot GET /api/...", "error": "Not Found", "statusCode": 404 }` (el verbo cambia según la petición) |
| 503 | `GET /api/db/health` con la base caída (`src/database/database.controller.ts`) | `{ "status": "disconnected", "message": "No se pudo conectar con PostgreSQL" }` |
| 500 | Error interno no controlado (p. ej. falla de `pg`) | `{ "statusCode": 500, "message": "Internal server error" }`. Formato por defecto de Nest; no verificado en runtime. |

Los 400 de validación toman el primer mensaje del DTO (`exceptionFactory` en
`src/main.ts`). Si no hay mensaje, responden `"Datos no válidos"`.

### Usuarios suspendidos

Cuando `gesnova.usuarios.estado` es `Suspendido`, la API desconecta al usuario:

- `login` con la clave correcta borra todas sus sesiones y responde 401.
- `auth/yo` borra todas sus sesiones y responde 401. Las siguientes llamadas
  con el mismo token responden `"Sesión vencida"`.

Este backend no cambia el estado a `Suspendido`; solo lo lee. Un login con clave
incorrecta responde el mensaje genérico, sin revelar el estado de la cuenta.

### Prueba rápida en Postman

1. Iniciar `npm run start:dev`.
2. Crear `GET http://localhost:3000/api/health`.
3. Crear `GET http://localhost:3000/api/db/health`.
4. Crear `POST http://localhost:3000/api/auth/login` con cuerpo JSON.
5. Copiar `token` de la respuesta.
6. Crear `GET http://localhost:3000/api/auth/yo` con header
   `X-Gesnova-Token: <token>`.

No enviar `DATABASE_URL` a Postman: NestJS hace la conexión a Neon.

## 4. Compilar para producción

```bash
npm run build
npm run start:prod
```

Render puede ejecutar estos comandos:

- **Build Command:** `npm ci --include=dev && npm run build` (con `NODE_ENV=production`, `npm install` omite devDependencies y `nest build` falla)
- **Start Command:** `npm run start:prod`

Configurar en Render las variables `DATABASE_URL`, `NODE_ENV=production`, `NODE_VERSION=20.18.0` y `CORS_ORIGINS=https://josegalvez1985.github.io`. Es un valor provisorio (el front se publica en GitHub Pages); cuando el front pase a gesnova.org habrá que agregar `https://gesnova.org` y `https://www.gesnova.org`. El origen va solo con esquema y host, sin ruta ni `/` final.

Render asigna automáticamente la variable `PORT`; la aplicación ya la utiliza.

## 5. Conectar React

Desde React, la URL base de la API será, por ejemplo:

```text
https://api.gesnova.org/api
```

Guía de integración para el frontend: [`docs/integracion-frontend.md`](docs/integracion-frontend.md).

Ejemplo con `fetch`:

```javascript
const respuesta = await fetch('https://api.gesnova.org/api/health');
const datos = await respuesta.json();
console.log(datos);
```

Durante desarrollo local, usar `http://localhost:3000/api`.

## 6. Base de datos y seguridad

- La conexión a Neon se realiza exclusivamente desde NestJS.
- Nunca colocar `DATABASE_URL`, contraseña de PostgreSQL ni credenciales privadas en React.
- El pool PostgreSQL está limitado a 5 conexiones.
- Las consultas usan parámetros `$1`, `$2`, etc.
- Las contraseñas se hashean con bcrypt; el token se guarda como SHA-256.
- Las escrituras relacionadas usan transacciones.
- Las tablas existentes no se modifican desde este backend.
- Antes de publicar endpoints de negocio, implementar autorización por rol y
  aislamiento por empresa.
- No habilitar permisos públicos generales en Neon como sustituto de la seguridad del backend.

## 7. Validación

```bash
npm run build
npm test -- --runInBand
npx tsc --noEmit
```

`npm test` ejecuta `src/auth/auth.service.spec.ts`, con 4 pruebas y `DatabaseService`
mockeado (no se conecta a Neon):

1. Registro: crea empresa y administrador dentro de una transacción (`BEGIN` y `COMMIT`).
2. Login correcto: devuelve un token de 64 caracteres y el perfil del usuario.
3. Login de usuario suspendido: borra sus sesiones y responde 401 con el mensaje de suspensión.
4. Perfil de usuario suspendido: `profile` borra sus sesiones y responde 401.

Las pruebas no cubren el `ValidationPipe`, el formato HTTP ni las consultas SQL
reales. Esas partes se verifican con `curl` o Postman contra la API en marcha.

`npm run lint` está definido, pero requiere agregar una configuración
`eslint.config.js` compatible con ESLint 9.

## Estructura

```text
src/
  auth/
    auth.controller.ts
    auth.module.ts
    auth.service.ts
    auth.service.spec.ts
    dto/
      auth.dto.ts
  database/
    database.controller.ts
    database.module.ts
    database.service.ts
  app.controller.ts
  app.module.ts
  app.service.ts
  main.ts
```

## Próximos pasos

1. Agregar guardas y autorización por rol, con aislamiento por empresa. Es requisito
   antes de publicar endpoints de negocio.
2. Implementar cambio de contraseña y recuperación.
3. Crear módulos REST según las tablas reales de Gesnova.
4. Agregar `eslint.config.js` para que `npm run lint` funcione.
5. Desplegar el servicio en Render y configurar `api.gesnova.org`.
6. Hacer que el JSON malformado responda con `{ "error": "..." }` (hoy sale en formato Nest).
