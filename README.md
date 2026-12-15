# Gesnova API — NestJS + PostgreSQL

Backend REST de Gesnova desarrollado con **NestJS 11, TypeScript y Node.js**.
Se conecta a PostgreSQL en Neon y actualmente implementa registro, login,
validación de sesión y logout.

## Estado actual

Actualizado el 15/12/2026.

- Backend: NestJS 11 + TypeScript.
- Base de datos: PostgreSQL en Neon, proyecto `gesnova`, esquema `gesnova`.
- Autenticación: registro, login, perfil y logout.
- Contraseñas: bcrypt con 12 rondas.
- Sesiones: token aleatorio en `X-Gesnova-Token`; solo se guarda su SHA-256.
- Frontend compatible: usa `/api` y `X-Gesnova-Token`.
- Pendiente: autorización por rol, cambio de contraseña, recuperación y módulos
  CRUD de negocio.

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
DATABASE_URL=postgresql://usuario:contraseña@host/base?sslmode=require
CORS_ORIGINS=http://localhost:5173,http://localhost:8080
```

No subir `.env` a GitHub. El archivo `.env` está excluido mediante `.gitignore`.

Si `DATABASE_URL` no está configurada, la API inicia, pero los endpoints de base
de datos y autenticación no podrán consultar Neon.

## 3. Ejecutar en desarrollo

```bash
npm run start:dev
```

La API queda disponible en:

- `GET http://localhost:3000/api/health` — comprueba que NestJS está activo.
- `GET http://localhost:3000/api/db/health` — comprueba la conexión con PostgreSQL.
- `POST http://localhost:3000/api/auth/registro` — crea una empresa y su administrador.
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

- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm run start:prod`

Configurar en Render las variables `DATABASE_URL`, `NODE_ENV=production` y `CORS_ORIGINS=https://gesnova.org` (agregar también `https://www.gesnova.org` si se utiliza).

Render asigna automáticamente la variable `PORT`; la aplicación ya la utiliza.

## 5. Conectar React

Desde React, la URL base de la API será, por ejemplo:

```text
https://api.gesnova.org/api
```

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

La prueba de autenticación cubre registro y login. `npm run lint` está definido,
pero requiere agregar una configuración `eslint.config.js` compatible con ESLint 9.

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

1. Agregar guardas y autorización por rol.
2. Implementar cambio de contraseña y recuperación.
3. Crear módulos REST según las tablas reales de Gesnova.
4. Desplegar el servicio en Render y configurar `api.gesnova.org`.
