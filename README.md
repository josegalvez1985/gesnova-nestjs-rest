# Gesnova API — NestJS + Node.js + REST

Proyecto inicial de backend para Gesnova. Está desarrollado en **TypeScript sobre Node.js con NestJS** y expone una API REST. No utiliza Java ni Spring Boot.

## Requisitos

- Node.js 20 o superior (recomendado: versión LTS).
- npm.
- Una base PostgreSQL en Neon (opcional para probar primero la API de salud).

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
CORS_ORIGINS=http://localhost:5173
```

No subir `.env` a GitHub. El archivo `.env` está excluido mediante `.gitignore`.

Si todavía no configuraste Neon, podés dejar `DATABASE_URL` sin completar. La API de salud seguirá funcionando; el endpoint de base de datos no.

## 3. Ejecutar en desarrollo

```bash
npm run start:dev
```

La API queda disponible en:

- `GET http://localhost:3000/api/health` — comprueba que NestJS está activo.
- `GET http://localhost:3000/api/db/health` — comprueba la conexión con PostgreSQL.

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
- El pool PostgreSQL está limitado inicialmente a 5 conexiones. Es un valor conservador de partida, no una cifra definitiva. Revisar el total de conexiones si se despliegan varias instancias del backend.
- Las tablas existentes en Neon no se modifican ni se recrean.
- Antes de crear endpoints para datos reales, implementar autenticación, autorización, validación de entradas y reglas para separar los datos de cada empresa.
- No habilitar permisos públicos generales en Neon como sustituto de la seguridad del backend.

## Estructura inicial

```text
src/
  database/
    database.controller.ts
    database.module.ts
    database.service.ts
  app.controller.ts
  app.module.ts
  app.service.ts
  main.ts
```

## Próximos pasos sugeridos

1. Ejecutar localmente y verificar `/api/health`.
2. Configurar `DATABASE_URL` y verificar `/api/db/health`.
3. Crear los módulos REST según las tablas reales de Gesnova.
4. Preparar autenticación y autorización antes de publicar operaciones de negocio.
5. Desplegar el servicio en Render y configurar `api.gesnova.org`.
