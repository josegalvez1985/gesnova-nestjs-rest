# Guía de integración: API de Gesnova (para React)

Describe lo que el backend hace hoy (verificado el 16/12/2026). Lo que no figure acá todavía no existe.

## 1. URL base y configuración

| Entorno | URL base |
| --- | --- |
| Desarrollo | `http://localhost:3000/api` |
| Producción | `https://gesnova-api.onrender.com/api` |

Desarrollo usa el puerto 3000 por defecto (variable `PORT`, `src/main.ts`). Producción corre en Render (`render.yaml`). El dominio propio previsto es `api.gesnova.org`, todavía no configurado: cuando exista, cambia solo la URL base.

Variable de entorno sugerida (Vite):

```env
# .env.development
VITE_API_URL=http://localhost:3000/api

# .env.production
VITE_API_URL=https://gesnova-api.onrender.com/api
```

```ts
const API_URL = import.meta.env.VITE_API_URL as string;
```

**CORS:** el backend solo acepta los orígenes de su variable `CORS_ORIGINS`:

- Producción (`render.yaml`): `https://josegalvez1985.github.io` y `http://localhost:8080`.
- Desarrollo (`.env.example`): `http://localhost:5173` y `http://localhost:8080`. Si la variable no está definida, el backend usa solo `http://localhost:5173` (`src/app.setup.ts`).

Si el front corre en otro origen o puerto, hay que agregarlo en `CORS_ORIGINS`. Métodos permitidos: `GET`, `POST`, `PATCH`, `DELETE` y `OPTIONS`. Headers permitidos: `Content-Type` y `X-Gesnova-Token`.

## 2. Autenticación

- No hay cookies. La sesión es un token opaco de 64 caracteres hexadecimales que viaja en el header `X-Gesnova-Token`.
- Se obtiene en `POST /auth/login`. Todas las rutas exigen ese header, salvo `GET /health`, `GET /db/health`, `POST /auth/registro`, `POST /auth/login` y `POST /auth/logout` (ver sección 4).
- Un token con formato inválido responde 401 `Sesión vencida`.
- No uses `credentials: "include"`; no hace falta.
- Duración: 8 horas con `recordar: false`, 30 días con `recordar: true`. La fecha viene en `vence_en` (ISO 8601, UTC).
- No hay refresh de token: al vencer, hay que iniciar sesión de nuevo.

Dónde guardar la sesión (`token`, `vence_en`, `usuario`):

| `recordar` | Almacenamiento | Motivo |
| --- | --- | --- |
| `true` | `localStorage` | Sobrevive al cierre del navegador (hasta 30 días) |
| `false` | `sessionStorage` | Se pierde al cerrar la pestaña (máx. 8 horas) |

Antes de usar un token guardado, compará `vence_en` con la hora actual; si ya pasó, borralo sin llamar al servidor.

## 3. Formato de errores

Todos los errores responden el mismo formato, sin campo `statusCode`:

```json
{ "error": "mensaje en español" }
```

Status posibles: 400, 401, 403, 404, 409, 500 y 503. El texto de `error` ya viene en español y se puede mostrar tal cual al usuario. Un 401 además cierra la sesión (sección 6).

Textos fijos del backend (`src/common/all-exceptions.filter.ts`):

| Caso | Status | `error` |
| --- | --- | --- |
| JSON malformado | 400 | `El JSON enviado no es válido` |
| Ruta inexistente | 404 | `No se encontró el recurso` |
| Error no controlado | 500 | `Ocurrió un error, intentá de nuevo` (el detalle queda solo en el log del servidor) |
| Base caída (`GET /db/health`) | 503 | `No se pudo conectar con PostgreSQL` |

Textos genéricos para errores de PostgreSQL que ningún módulo traduce (`src/common/pg-errors.ts`). Cada módulo puede reemplazar el texto por código:

| Código PostgreSQL | Status | `error` |
| --- | --- | --- |
| `23503` | 409 | No se puede completar la operación porque el registro está relacionado con otros datos |
| `23505` | 409 | Ya existe un registro con esos datos |
| `23514` | 400 | Hay un valor que no está permitido |
| `22P02` | 400 | Hay un valor con formato no válido |
| `22007` | 400 | Hay una fecha con formato no válido |

Regla práctica: si la respuesta trae `error` como texto, mostralo. Si no hay JSON (por ejemplo, cuerpo vacío), usá un mensaje genérico.

## 4. Endpoints

### 4.1 `GET /health`

Público. 200:

```json
{ "status": "ok", "application": "Gesnova API", "technology": "NestJS + Node.js + REST", "timestamp": "2026-12-16T12:11:30.272Z" }
```

### 4.2 `GET /db/health`

Público, solo para diagnóstico (no forma parte del flujo de login). 200:

```json
{ "status": "connected", "database": { "fecha_servidor": "2026-12-16T12:11:32.563Z", "base_datos": "gesnova" } }
```

503 si la base no responde:

```json
{ "error": "No se pudo conectar con PostgreSQL" }
```

### 4.3 `POST /auth/registro`

Crea una empresa y su usuario administrador. **No inicia sesión ni devuelve token**: después hay que llamar a `/auth/login`.

- Headers: `Content-Type: application/json`. Sin token.
- Éxito: **201**.
- Todos los campos son obligatorios salvo `ruc`. No envíes campos extra: el backend responde 400.

| Campo | Tipo | Reglas (replicarlas en el formulario) |
| --- | --- | --- |
| `empresa` | string | 1 a 150 caracteres (se recortan espacios) |
| `ruc` | string, opcional | Hasta 30 caracteres. Si está vacío, omití el campo |
| `moneda` | `"PYG"` \| `"USD"` \| `"ARS"` | Uno de esos valores |
| `zona_horaria` | `"America/Asuncion"` \| `"America/Argentina/Buenos_Aires"` \| `"America/Sao_Paulo"` | Uno de esos valores |
| `nombre` | string | 1 a 150 caracteres (se recortan espacios) |
| `username` | string | 3 a 50 caracteres, sin espacios ni `@` |
| `email` | string | Correo válido, hasta 150 caracteres |
| `clave` | string | 8 a 100 caracteres, al menos una letra y un número |

Request:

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

Respuesta 201:

```json
{ "email": "ana@empresa.com" }
```

Errores:

| Status | `error` | En la UI |
| --- | --- | --- |
| 400 | `El nombre de la empresa es obligatorio y debe tener hasta 150 caracteres` | Marcar `empresa` |
| 400 | `El RUC debe ser texto de hasta 30 caracteres` / `El RUC debe tener hasta 30 caracteres` | Marcar `ruc` |
| 400 | `Moneda no válida` | Marcar `moneda` |
| 400 | `Zona horaria no válida` | Marcar `zona_horaria` |
| 400 | `El nombre es obligatorio y debe tener hasta 150 caracteres` | Marcar `nombre` |
| 400 | `El usuario es obligatorio` / `El usuario debe tener entre 3 y 50 caracteres, sin espacios ni @` | Marcar `username` |
| 400 | `Ingresá un correo válido` / `El correo debe tener hasta 150 caracteres` | Marcar `email` |
| 400 | `La contraseña debe tener entre 8 y 100 caracteres, con letras y números` | Marcar `clave` |
| 400 | `El campo "<nombre>" no está permitido` | Bug del front: se envió un campo de más |
| 409 | `Ya existe una empresa con ese RUC` | Marcar `ruc` |
| 409 | `Ese nombre de usuario ya está en uso` | Marcar `username` |
| 409 | `Ya existe una cuenta con ese correo` | Marcar `email` |
| 409 | `Ya existe una cuenta o empresa con esos datos` | Error general del formulario |

El backend devuelve un solo mensaje por vez (el primero que falla), no un mapa por campo. Validá primero en el cliente con las reglas de la tabla y usá el texto del servidor como respaldo.

### 4.4 `POST /auth/login`

- Headers: `Content-Type: application/json`. Sin token.
- Éxito: **200**.

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `usuario` | string | 1 a 100 caracteres. Acepta `username` o correo (si contiene `@` se busca como correo). No distingue mayúsculas |
| `clave` | string | 1 a 100 caracteres. No se recorta: no hagas `trim()` de la contraseña |
| `recordar` | boolean | **Obligatorio.** `true` = 30 días, `false` = 8 horas |

```json
{ "usuario": "ana", "clave": "ClaveSegura123", "recordar": false }
```

Respuesta 200:

```json
{
  "token": "9f3c…(64 caracteres hexadecimales)",
  "vence_en": "2026-12-16T20:11:30.272Z",
  "usuario": {
    "id": 1,
    "nombre": "Ana Pérez",
    "username": "ana",
    "email": "ana@empresa.com",
    "rol": "Administrador",
    "empresa_id": 1,
    "empresa": "Servicios Técnicos S.A.",
    "cambiar_clave": false
  }
}
```

Errores:

| Status | `error` | En la UI |
| --- | --- | --- |
| 400 | `El usuario es obligatorio y debe tener hasta 100 caracteres` | Marcar el campo |
| 400 | `La contraseña es obligatoria y debe tener hasta 100 caracteres` | Marcar el campo |
| 400 | `El campo recordar debe ser verdadero o falso` | Bug del front: enviar siempre un booleano |
| 400 | `El campo "<nombre>" no está permitido` | Bug del front |
| 401 | `Usuario o contraseña incorrectos` | Mostrar en el formulario. **No redirigir** |
| 401 | `Ingreso bloqueado por 5 intentos fallidos. Probá de nuevo en 15 minutos.` | Mostrar el mensaje |
| 401 | `Tu cuenta está suspendida. Comunicate con el administrador de tu empresa.` | Mostrar el mensaje |

Bloqueo por intentos:
- 5 contraseñas incorrectas seguidas con un usuario existente bloquean esa cuenta 15 minutos. El quinto intento fallido todavía responde `Usuario o contraseña incorrectos`; desde el siguiente, responde el mensaje de bloqueo.
- Durante el bloqueo, incluso la contraseña correcta responde 401 con el mensaje de bloqueo.
- Un usuario inexistente responde el mismo mensaje genérico (no revela si existe).
- El servidor no informa intentos restantes ni hora de desbloqueo; el bloqueo solo se distingue por el texto.

### 4.5 `GET /auth/yo`

Devuelve el perfil asociado al token. Usalo al cargar la app para validar la sesión guardada.

- Headers: `X-Gesnova-Token: <token>`.
- 200: el mismo objeto `usuario` del login.

Errores (todos 401):

| `error` | Significado |
| --- | --- |
| `Sesión no iniciada` | No se envió el header |
| `Sesión vencida` | Token con formato inválido, inexistente, vencido o cerrado con logout |
| `Tu cuenta está suspendida. Comunicate con el administrador de tu empresa.` | Usuario suspendido; el servidor borró todas sus sesiones |

En los tres casos: limpiar la sesión local y enviar al login mostrando el mensaje.

### 4.6 `POST /auth/logout`

- Headers: `X-Gesnova-Token: <token>`. Sin body.
- Éxito: **204 sin cuerpo** (no llames a `res.json()`).
- Con un token de formato inválido, inexistente o vencido también responde 204.
- 401 `Sesión no iniciada` si falta el header.
- Limpiá la sesión local siempre, aunque la llamada falle (por ejemplo, sin red).

## 5. Tipos TypeScript

```ts
export type Moneda = "PYG" | "USD" | "ARS";
export type ZonaHoraria =
  | "America/Asuncion"
  | "America/Argentina/Buenos_Aires"
  | "America/Sao_Paulo";

export interface RegistroBody {
  empresa: string;
  ruc?: string;
  moneda: Moneda;
  zona_horaria: ZonaHoraria;
  nombre: string;
  username: string;
  email: string;
  clave: string;
}
export interface RegistroResponse { email: string }

export interface LoginBody { usuario: string; clave: string; recordar: boolean }

export interface Usuario {
  id: number;
  nombre: string;
  username: string;
  email: string;
  rol: string | null; // null si el usuario no tiene rol (hoy no ocurre: el registro siempre asigna "Administrador")
  empresa_id: number; // solo lectura: nunca enviarlo al backend
  empresa: string;
  cambiar_clave: boolean; // hoy siempre false
}
export interface LoginResponse { token: string; vence_en: string; usuario: Usuario }
```

Los ids llegan como número JSON, no como string: pg convierte los `BIGINT` y `NUMERIC` de PostgreSQL a `number` en `src/database/pg-types.ts`. Lo mismo aplica a los montos de los endpoints de negocio cuando existan.

## 6. Flujo recomendado

1. **Registro:** `POST /auth/registro`; con 201, llevar al login (con el correo precargado).
2. **Login:** `POST /auth/login`; guardar `{ token, vence_en, usuario }` según `recordar`.
3. **Al cargar la app:** si hay sesión guardada y `vence_en` es futuro, llamar `GET /auth/yo`. 200 → actualizar el usuario en memoria; 401 → limpiar y enviar al login. Sin sesión → login.
4. **401 global:** un 401 de cualquier ruta que no sea `/auth/login`, `/auth/registro` o `/auth/logout` significa sesión no iniciada, vencida o suspendida → limpiar sesión y redirigir al login. Un 401 de `/auth/login` es de credenciales: mostrarlo en el formulario (si redirigís, entrás en bucle). Un 401 de `/auth/logout` significa que ya no había sesión: limpiar localmente, sin redirigir.
5. **403:** mostrar el mensaje que trae `error` y **no cerrar sesión**. Solo un 401 lleva al login. Hoy ninguna ruta responde 403 (ver sección 9).
6. **Logout:** `POST /auth/logout` y limpiar la sesión local siempre.

## 7. Cliente fetch mínimo

```ts
const API_URL = import.meta.env.VITE_API_URL as string;
const KEY = "gesnova_sesion";

export interface Sesion { token: string; vence_en: string; usuario: Usuario }

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function leerSesion(): Sesion | null {
  const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
  if (!raw) return null;
  const s = JSON.parse(raw) as Sesion;
  if (new Date(s.vence_en).getTime() <= Date.now()) {
    limpiarSesion();
    return null;
  }
  return s;
}

export function guardarSesion(s: Sesion, recordar: boolean) {
  limpiarSesion();
  (recordar ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(s));
}

export function limpiarSesion() {
  localStorage.removeItem(KEY);
  sessionStorage.removeItem(KEY);
}

// Registrar desde la app, p. ej.: onSesionInvalida((msg) => navigate("/login", { state: { msg } }))
let alSesionInvalida: (mensaje: string) => void = () => {};
export const onSesionInvalida = (fn: (m: string) => void) => { alSesionInvalida = fn; };

// 401 en estas rutas no redirige: en login es un error de credenciales; en logout ya no hay sesión.
const RUTAS_PUBLICAS = ["/auth/login", "/auth/registro", "/auth/logout", "/health", "/db/health"];

export async function api<T>(
  ruta: string,
  opciones: { method?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (opciones.body !== undefined) headers["Content-Type"] = "application/json";
  const sesion = leerSesion();
  if (sesion) headers["X-Gesnova-Token"] = sesion.token;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${ruta}`, {
      method: opciones.method ?? "GET",
      headers,
      body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "No se pudo conectar con el servidor");
  }

  if (res.status === 204) return undefined as T;

  let data: any = null;
  try { data = await res.json(); } catch { /* cuerpo vacío o no JSON */ }

  if (res.ok) return data as T;

  const mensaje =
    typeof data?.error === "string" ? data.error : "Ocurrió un error, intentá de nuevo";

  if (res.status === 401 && !RUTAS_PUBLICAS.includes(ruta)) {
    limpiarSesion();
    alSesionInvalida(mensaje);
  }
  // 403: no toca la sesión; la pantalla que llamó muestra el mensaje.
  throw new ApiError(res.status, mensaje);
}
```

Si `res.json()` falla (cuerpo vacío o no JSON), `data` queda en `null` y el mensaje es el genérico. Las respuestas de error del backend ya llegan con `error` en texto, así que no hace falta más lógica.

## 8. Ejemplos de uso

```ts
// Registro
await api<RegistroResponse>("/auth/registro", {
  method: "POST",
  body: {
    empresa: "Servicios Técnicos S.A.", moneda: "PYG", zona_horaria: "America/Asuncion",
    nombre: "Ana Pérez", username: "ana", email: "ana@empresa.com", clave: "ClaveSegura123",
  } satisfies RegistroBody,
});

// Login
async function login(usuario: string, clave: string, recordar: boolean) {
  const r = await api<LoginResponse>("/auth/login", {
    method: "POST",
    body: { usuario, clave, recordar } satisfies LoginBody,
  });
  guardarSesion(r, recordar);
  return r.usuario;
}

// Validar sesión al cargar la app
async function iniciarApp(): Promise<Usuario | null> {
  const sesion = leerSesion();
  if (!sesion) return null;
  try {
    return await api<Usuario>("/auth/yo");
  } catch (e) {
    // Sin red: mantener la sesión guardada; un 401 ya la limpió.
    return e instanceof ApiError && e.status === 0 ? sesion.usuario : null;
  }
}

// Logout: la sesión local se limpia aunque la llamada falle
async function logout() {
  try { await api<void>("/auth/logout", { method: "POST" }); }
  catch { /* sin red o sin sesión: igual se limpia abajo */ }
  finally { limpiarSesion(); }
}
```

## 9. Lo que todavía no existe

- **Restricción por rol:** el perfil trae `rol` (el registro crea `"Administrador"`), pero ninguna ruta usa `@Roles`. Hoy ningún endpoint responde 403 por rol.
- **Endpoints de negocio** (clientes, ventas, etc.): solo existen los de esta guía. Se implementan por módulos, según la guía de CRUDs del repo del front (`docs/guia-backend-cruds.md` en ese repo). Próximos previstos: `GET /roles`, `GET /categorias` y `GET /empresa` / `PATCH /empresa`.
- **Cambio y recuperación de contraseña:** no hay columna `cambiar_clave` en la base, así que el campo es siempre `false` y no hay ruta para cambiar la clave. El 403 por cambio de clave pendiente (`Tenés que cambiar tu contraseña antes de continuar`) no se activa hasta que exista esa columna.
- **Refresh de token.**
- **Alta de usuarios adicionales, edición de perfil y suspensión** desde la API.
