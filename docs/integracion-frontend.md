# Guía de integración: API de Gesnova (para React)

Describe lo que el backend hace hoy (auth verificada el 16/12/2026; los endpoints de negocio de la sección 4.7 están probados con una base simulada y falta verificarlos contra una base real). Lo que no figure acá todavía no existe.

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

### 4.6.1 `PATCH /auth/clave` (cambiar la propia clave)

- Headers: `X-Gesnova-Token`. Body: `{ "clave_actual": "...", "clave_nueva": "..." }`. `clave_nueva`: 8-100 caracteres, con letras y números.
- Cualquier usuario autenticado puede usarla (también "Solo lectura" y usuarios sin rol). Éxito: **204 sin cuerpo**.
- Cierra las **otras** sesiones del usuario; la actual sigue válida.
- Errores, todos 400 (nunca 401, para no cerrar la sesión en el front): `La clave actual no es correcta` (cuenta para el bloqueo del login: 5 fallos, 15 minutos), `Ingreso bloqueado por 5 intentos fallidos. Probá de nuevo en 15 minutos.`, `La nueva clave debe ser distinta de la actual`, y los de validación (`La contraseña debe tener entre 8 y 100 caracteres, con letras y números`, `La clave actual es obligatoria`).

### 4.6.2 Usuarios: `/usuarios` (solo Administrador)

Otros roles reciben 403 `No tenés permiso para esta acción`. Un `:id` de otra empresa responde 404 `No se encontró el registro`. Salida siempre `{ id, nombre, username, email, rol_id, rol, estado, ultimo_acceso, creado_en }` (`estado`: `Activo` | `Suspendido`).

| Método y ruta | Body | Respuesta |
| --- | --- | --- |
| `GET /usuarios` | n/a | 200 array ordenado por nombre |
| `GET /usuarios/:id` | n/a | 200 objeto |
| `POST /usuarios` | `{ nombre, username, email, rol_id, clave }` | 201 objeto |
| `PATCH /usuarios/:id` | parcial: `nombre`, `username`, `email`, `rol_id`, `estado` (`{}` da 400 `No hay campos para actualizar`; `clave` no se acepta) | 200 objeto |
| `POST /usuarios/:id/restablecer-clave` | `{ clave_nueva }` | 204 sin cuerpo |

- Validación de `nombre`, `username`, `email` y clave: mismas reglas y mensajes que `POST /auth/registro`. `rol_id` obligatorio al crear (`El rol es obligatorio`); si no existe, 400 `El rol no existe`.
- 409 `El usuario o el email ya está en uso` (username o email duplicado, sin distinguir mayúsculas, en toda la base).
- 409 `No podés cambiar tu propio rol` y 409 `No podés suspender tu propio usuario`.
- Suspender cierra todas sus sesiones. Reactivar y restablecer clave ponen el contador de intentos en 0 y quitan el bloqueo.
- Restablecer clave de otro usuario cierra todas sus sesiones; si es el propio administrador, cierra sus otras sesiones y conserva la actual.
- La clave se define al crear o restablecer; no hay correo ni cambio obligatorio (`cambiar_clave` sigue en `false`).

### 4.7 Endpoints de negocio (CRUD)

Todos exigen `X-Gesnova-Token` y un usuario **con rol asignado** (si no: 403, ver sección 3). La empresa sale **siempre de la sesión**: nunca se envía `empresa_id` (si se manda, 400 `El campo "empresa_id" no está permitido`). Un `:id` de otra empresa responde 404 igual que uno inexistente. El rol "Solo lectura" solo puede hacer GET (en POST/PATCH/DELETE recibe 403 `No tenés permiso para esta acción`) y `PATCH /empresa` es solo para Administrador; para el resto, cualquier otro rol puede usarlos (matriz de permisos pendiente).

#### Reglas comunes

| Operación | Ruta | Éxito | Respuesta |
| --- | --- | --- | --- |
| Listar | `GET /recurso` | 200 | Array con todo lo de la empresa (sin paginar; el front busca y filtra) |
| Detalle | `GET /recurso/:id` | 200 | Objeto |
| Crear | `POST /recurso` | 201 | El objeto creado (misma forma que el detalle) |
| Editar | `PATCH /recurso/:id` | 200 | El objeto completo actualizado. Parcial: solo lo enviado |
| Eliminar | `DELETE /recurso/:id` | 204 | Sin cuerpo |

- Ids y montos son **números JSON** (no strings). Fechas `DATE`: string `YYYY-MM-DD`. Marcas de tiempo (`creado_en`): ISO 8601 UTC. La PK sale siempre como `id`; las FK conservan su nombre (`cliente_id`) y vienen acompañadas del nombre legible (`cliente`).
- Strings: se recortan espacios. Un opcional vacío (`""`) se guarda como `null`. Un obligatorio vacío da 400 `El campo "x" es obligatorio`.
- Los campos de solo lectura (`id`, `creado_en`, `*_nombre`, `alerta`, `ordenes_activas`, `numero`, `codigo` (productos y equipos), `fecha_cierre`, `estado_actual`, etc.) **no se aceptan**: 400 `El campo "x" no está permitido`.
- Los selects (estado, tipo, prioridad…) se validan con tildes y mayúsculas exactas: 400 `El campo "estado" debe ser uno de: Activo, Inactivo`.
- Montos/cantidades: número `>= 0` con hasta 2 decimales (`El campo "precio" debe ser un número mayor o igual a 0`).
- Una FK del body (`cliente_id`, `tecnico_id`, …) que no existe **o es de otra empresa** da 400 con el mismo mensaje (ej. `El cliente indicado no existe`).
- `:id` no numérico o `<= 0`: 400 `El id no es válido`. Id inexistente o de otra empresa: 404 `{ "error": "No se encontró el registro" }`.
- `PATCH` con `{}`: 400 `No hay campos para actualizar`.
- El borrado es físico. Si el registro está referenciado: 409 con el mensaje del módulo (se muestra tal cual).
- "Hoy" (fechas por defecto, atrasadas, vencidos) se calcula con la zona horaria de la empresa.

#### Catálogos (solo lectura)

`GET /roles` y `GET /categorias` (200, ordenados por `id`). Sirven para llenar los selects (`categoria_id`).

```json
[ { "id": 1, "nombre": "Administrador" }, { "id": 2, "nombre": "Supervisor" } ]
```

Si el array viene incompleto, falta cargar los catálogos (`database/seeds.sql`, lo corre Jose).

#### Empresa: `GET /empresa`, `PATCH /empresa`

Sin `:id` (es la empresa de la sesión). No hay `POST` ni `DELETE`.

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `nombre_comercial` | string | No vacío, hasta 150 |
| `razon_social` | string \| null | Hasta 150 |
| `ruc` | string \| null | Hasta 30. Único en todo el sistema: duplicado → 409 `Ya existe una empresa con ese RUC` |
| `telefono` | string \| null | Hasta 40 |
| `email` | string \| null | Email válido, hasta 150 |
| `direccion` | string \| null | Hasta 250 |
| `moneda` | string | `PYG`, `USD`, `ARS` |
| `zona_horaria` | string | `America/Asuncion`, `America/Argentina/Buenos_Aires`, `America/Sao_Paulo` |
| `prefijo_ot` | string | 1 a 10 caracteres. Cambiarlo no renumera las órdenes existentes |
| `dias_alerta` | entero | 0 a 9999 |

Salida: `id`, `nombre_comercial`, `razon_social`, `ruc`, `telefono`, `email`, `direccion`, `moneda`, `zona_horaria`, `prefijo_ot`, `dias_alerta`, `creado_en`.

#### Sucursales: `/sucursales`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `nombre` | string | Sí | Hasta 150 |
| `ciudad` | string | Sí | Hasta 100 |
| `direccion` | string \| null | No | Hasta 250 |
| `responsable_id` | entero \| null | No | Usuario de tu empresa; si no: 400 `El responsable indicado no existe` |
| `empleados` | entero | No (0) | 0 a 999999 |
| `estado` | string | No (`Activa`) | `Activa`, `En apertura`, `Cerrada` |

Salida: `id`, `nombre`, `ciudad`, `direccion`, `responsable_id`, `responsable` (nombre o `null`), `empleados`, `estado`, `creado_en`. Orden: `id` descendente.

```json
// POST /api/sucursales
{ "nombre": "Sucursal Este", "ciudad": "Ciudad del Este", "responsable_id": 7, "empleados": 11 }
// 201
{ "id": 2, "nombre": "Sucursal Este", "ciudad": "Ciudad del Este", "direccion": null, "responsable_id": 7, "responsable": "Diego Ruiz", "empleados": 11, "estado": "Activa", "creado_en": "2026-12-16T14:03:00.000Z" }
```

#### Clientes: `/clientes`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `nombre` | string | Sí | Hasta 150 |
| `contacto` | string | Sí | Hasta 150 |
| `email` | string | Sí | Email válido, hasta 150 |
| `telefono` | string \| null | No | Hasta 40 |
| `ciudad` | string \| null | No | Hasta 100 |
| `tipo` | string | No (`Empresa`) | `Empresa`, `Particular` |
| `estado` | string | No (`Activo`) | `Activo`, `Inactivo` |
| `fecha_alta` | fecha | No (hoy) | `YYYY-MM-DD` |

Salida: `id`, `nombre`, `contacto`, `email`, `telefono`, `ciudad`, `tipo`, `estado`, `fecha_alta`, `creado_en`. Orden: `id` descendente. No hay unicidad de nombre ni email.
`DELETE` con equipos u órdenes: 409 `No se puede eliminar el cliente porque tiene equipos u órdenes asociados. Pasalo a Inactivo.`

```json
// POST /api/clientes
{ "nombre": "Hotel Andino", "contacto": "Martín Ruiz", "email": "hotelandino@mail.com", "ciudad": "Asunción" }
// 201
{ "id": 18, "nombre": "Hotel Andino", "contacto": "Martín Ruiz", "email": "hotelandino@mail.com", "telefono": null, "ciudad": "Asunción", "tipo": "Empresa", "estado": "Activo", "fecha_alta": "2026-12-16", "creado_en": "2026-12-16T14:03:00.000Z" }
// 400
{ "error": "El campo \"email\" no tiene un formato válido" }
```

#### Proveedores: `/proveedores`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `nombre` | string | Sí | Hasta 150 |
| `categoria_id` | entero | Sí | Existe en `/categorias` (es el rubro); si no: 400 `La categoría indicada no existe` |
| `contacto` | string \| null | No | Hasta 150 |
| `telefono` | string \| null | No | Hasta 40 |
| `email` | string \| null | No | Email válido, hasta 150 |
| `estado` | string | No (`Activo`) | `Activo`, `Inactivo` |

Salida: `id`, `nombre`, `categoria_id`, `rubro` (nombre de la categoría), `contacto`, `telefono`, `email`, `estado`, `creado_en`. Orden: `id` descendente.

#### Servicios: `/servicios`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `nombre` | string | Sí | Hasta 150 |
| `descripcion` | string \| null | No | Hasta 1000 |
| `categoria_id` | entero | Sí | Existe en `/categorias`; si no: 400 `La categoría indicada no existe` |
| `duracion` | string \| null | No | Hasta 30, texto libre (`2 h`) |
| `precio` | número | Sí | `>= 0`, 2 decimales, hasta 9 999 999 999 999,99 |
| `estado` | string | No (`Activo`) | `Activo`, `Inactivo` |

Salida: `id`, `nombre`, `descripcion`, `categoria_id`, `categoria` (nombre), `duracion`, `precio`, `estado`, `creado_en`. Orden: `id` descendente.

#### Técnicos: `/tecnicos`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `nombre` | string | Sí | Hasta 150 |
| `email` | string | Sí | Email válido, hasta 150 |
| `categoria_id` | entero | Sí | Existe en `/categorias` (es la especialidad) |
| `usuario_id` | entero \| null | No | Usuario de tu empresa (`El usuario indicado no existe`). Un usuario solo puede estar en un técnico: 409 `Ese usuario ya está vinculado a otro técnico` |
| `rendimiento` | número | No (0) | 0 a 100, 2 decimales |
| `estado` | string | No (`Disponible`) | `Disponible`, `En campo`, `Licencia` |

Salida: `id`, `usuario_id`, `nombre`, `categoria_id`, `especialidad` (nombre de la categoría), `email`, `rendimiento`, `estado`, `ordenes_activas` (**solo lectura**: órdenes `Abierta`, `En progreso` y `En espera`). Orden: `id` descendente.
`DELETE`: las órdenes y mantenimientos del técnico quedan "Sin asignar". Con actividades: 409 `No se puede eliminar el técnico porque tiene actividades asignadas. Pasalo a Licencia o reasigná las actividades.`

#### Productos (inventario): `/productos`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `descripcion` | string | Sí | Hasta 250 (es el nombre) |
| `categoria` | string | No (`Repuestos`) | `Repuestos`, `Insumos`, `Herramientas` (texto, no es `categoria_id`) |
| `stock` | número | Sí | `>= 0`, 2 decimales, hasta 9 999 999 999,99 |
| `minimo` | número | No (0) | `>= 0` |
| `precio` | número | Sí | `>= 0` |

`codigo` lo genera el servidor (correlativo numérico por empresa como texto: `"1"`, `"2"`, ...) desde `gesnova.contadores`: **solo lectura**, no se envía en `POST` ni `PATCH` (400 `El campo "codigo" no está permitido`).

Salida: `id`, `codigo`, `descripcion`, `categoria`, `stock`, `minimo`, `precio`, `alerta` (**solo lectura**: `Stock bajo` si `stock <= minimo`, si no `OK`). Orden: `id` descendente.

```json
// POST /api/productos
{ "descripcion": "Termostato digital", "stock": 0, "minimo": 8, "precio": 210000 }
// 201
{ "id": 6, "codigo": "6", "descripcion": "Termostato digital", "categoria": "Repuestos", "stock": 0, "minimo": 8, "precio": 210000, "alerta": "Stock bajo" }
```

#### Equipos: `/equipos`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `nombre` | string | Sí | Hasta 150 |
| `cliente_id` | entero | Sí | Cliente de tu empresa: 400 `El cliente indicado no existe` |
| `categoria_id` | entero | Sí | 400 `La categoría indicada no existe` |
| `marca`, `modelo`, `serie` | string \| null | No | Hasta 80 |
| `estado` | string | No (`Operativo`) | `Operativo`, `En mantenimiento`, `Fuera de servicio` |

`codigo` lo genera el servidor (correlativo numérico por empresa como texto): **solo lectura**, no se envía (400 `El campo "codigo" no está permitido`).

Salida: `id`, `codigo`, `nombre`, `cliente_id`, `cliente`, `categoria_id`, `categoria`, `marca`, `modelo`, `serie`, `estado`, `creado_en`. Orden: `id` descendente.
`DELETE` **borra en cascada los mantenimientos del equipo**: avisá antes de confirmar.

#### Órdenes de trabajo: `/ordenes`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `cliente_id` | entero | Sí | Cliente de tu empresa: 400 `El cliente indicado no existe` |
| `tecnico_id` | entero \| null | No | Técnico de tu empresa (400 `El técnico indicado no existe`); `null` = Sin asignar |
| `descripcion` | string | Sí | Hasta 1000 |
| `fecha_apertura` | fecha | No (hoy) | `YYYY-MM-DD` |
| `fecha_prevista` | fecha \| null | No | Si hay ambas, `>= fecha_apertura`: 400 `La fecha prevista no puede ser anterior a la apertura` |
| `prioridad` | string | No (`Media`) | `Baja`, `Media`, `Alta`, `Urgente` |
| `estado` | string | No (`Abierta`) | `Abierta`, `En progreso`, `En espera`, `Completada`, `Cancelada` |
| `monto` | número | No (0) | `>= 0`, 2 decimales |

`numero` lo genera el servidor (`prefijo_ot` + correlativo por empresa desde `gesnova.contadores`, ej. `OT-2475`): no se envía en `POST` ni `PATCH` (400 `El campo "numero" no está permitido`). `fecha_cierre` es solo lectura: se completa al pasar a `Completada` (con la fecha de hoy de la empresa) y vuelve a `null` con cualquier otro estado. No se validan transiciones de estado.

Salida: `id`, `numero`, `cliente_id`, `cliente`, `tecnico_id`, `tecnico` (`"Sin asignar"` si no hay; usá `tecnico_id` para saber si hay), `descripcion`, `fecha_apertura`, `fecha_prevista`, `fecha_cierre`, `prioridad`, `estado`, `monto`. Orden: `fecha_apertura` descendente, luego `id` descendente.

```json
// POST /api/ordenes
{ "cliente_id": 5, "tecnico_id": 3, "descripcion": "Cambio de compresor cámara 2", "fecha_prevista": "2026-12-22", "prioridad": "Alta", "monto": 780000 }
// 201
{ "id": 25, "numero": "OT-2474", "cliente_id": 5, "cliente": "Frigorífico La Pampa", "tecnico_id": 3, "tecnico": "Diego Ruiz", "descripcion": "Cambio de compresor cámara 2", "fecha_apertura": "2026-12-16", "fecha_prevista": "2026-12-22", "fecha_cierre": null, "prioridad": "Alta", "estado": "Abierta", "monto": 780000 }
// PATCH /api/ordenes/25
{ "estado": "Completada" }
// 200 -> "fecha_cierre": "2026-12-16"
```

#### Mantenimientos: `/mantenimientos`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `equipo_id` | entero | Sí | Equipo de tu empresa: 400 `El equipo indicado no existe` |
| `tecnico_id` | entero \| null | No | Técnico de tu empresa |
| `frecuencia` | string | No (`Mensual`) | `Mensual`, `Trimestral`, `Semestral`, `Anual` |
| `fecha_proximo` | fecha | Sí | `YYYY-MM-DD` |
| `fecha_ultimo` | fecha \| null | No | `YYYY-MM-DD` |
| `estado` | string | No (`Programado`) | `Programado`, `Vencido`, `Realizado` |

No se acepta `cliente`: sale del equipo. Salida: `id`, `equipo_id`, `equipo` (`"<nombre> · <código>"`), `cliente_id`, `cliente`, `tecnico_id`, `tecnico` (`null` si no hay), `frecuencia`, `fecha_proximo`, `fecha_ultimo`, `estado`, `estado_actual`. Orden: `fecha_proximo` ascendente.
`estado_actual` es `Vencido` si `estado = 'Programado'` y `fecha_proximo` es anterior a hoy (zona de la empresa); si no, igual a `estado`. **Mostrá y filtrá por `estado_actual`.** Marcar `Realizado` no reprograma nada (pendiente).

#### Actividades: `/actividades`

| Campo | Tipo | Obl. | Reglas |
| --- | --- | --- | --- |
| `titulo` | string | Sí | Hasta 200 |
| `tecnico_id` | entero | Sí | Técnico de tu empresa (es el responsable): 400 `El técnico indicado no existe` |
| `tipo` | string | No (`Visita`) | `Visita`, `Llamada`, `Administrativo`, `Reunión` |
| `fecha` | fecha | Sí | `YYYY-MM-DD` |
| `estado` | string | No (`Pendiente`) | `Pendiente`, `En curso`, `Completada` |

Salida: `id`, `titulo`, `tipo`, `tecnico_id`, `responsable` (nombre del técnico), `fecha`, `estado`, `creado_en`. Orden: `fecha` descendente, luego `id` descendente.

#### Lecturas agregadas (solo `GET`)

**`GET /dashboard?periodo=30d`**: `periodo` = `7d`, `30d` (defecto), `90d`, `1y`; otro valor: 400. Acota solo `servicios_realizados` e `ingresos_periodo` (órdenes `Completada` por `fecha_cierre`, últimos N días contando hoy).

```json
{
  "kpis": { "total_clientes": 18, "ot_pendientes": 9, "ot_atrasadas": 3, "mantenimientos_programados": 7, "servicios_realizados": 21, "ingresos_periodo": 14200000 },
  "variacion": { "servicios_realizados": 12.5, "ingresos_periodo": 10.1, "total_clientes": 8.2 },
  "mensual": [ { "mes": "2026-06-01", "servicios": 14, "ingresos": 8600000, "gastos": 0 } ],
  "ordenes_por_estado": [ { "estado": "Abierta", "total": 4 } ],
  "ultimas_ordenes": [ { "id": 24, "numero": "OT-2473", "cliente": "Café Aurora", "descripcion": "Reemplazo de disyuntor", "tecnico": "Diego Ruiz", "prioridad": "Media", "estado": "Abierta" } ],
  "proximos_mantenimientos": [ { "id": 1, "equipo": "Split 18.000 BTU · EQ-100", "cliente": "Hotel Andino", "fecha_proximo": "2026-12-20", "estado_actual": "Programado" } ],
  "rendimiento_tecnicos": [ { "id": 3, "nombre": "Diego Ruiz", "rendimiento": 97 } ],
  "actividad_reciente": [ { "quien": "Sofía Fernández", "que": "completó la orden OT-2471", "tono": "success", "creado_en": "2026-12-16T13:51:00.000Z" } ],
  "tareas": { "total": 16, "completadas": 4, "pendientes": [ { "id": 3, "titulo": "Visita técnica", "fecha": "2026-12-20" } ] }
}
```

- `ot_atrasadas`: pendientes (`Abierta`, `En progreso`, `En espera`) con `fecha_prevista` anterior a hoy en la zona de la empresa. `mantenimientos_programados` cuenta `estado = 'Programado'` (incluye los ya vencidos por fecha).
- `variacion`: % contra el período anterior de igual largo, con un decimal; `null` si no hay base. `total_clientes`: crecimiento del total de clientes respecto del inicio del período.
- `mensual`: **siempre 7 meses** (el actual incluido), `mes` ascendente, `mes` = primer día del mes, con ceros donde no hay datos. `gastos` es 0 (no hay carga de gastos).
- `ordenes_por_estado`: siempre los 5 estados, con `total` 0 si no hay. `ultimas_ordenes`: 6; `proximos_mantenimientos`: 5 (excluye `Realizado`); `rendimiento_tecnicos`: 6 por `rendimiento` descendente; `actividad_reciente`: 5 (`quien` = `"Sistema"` si no hay usuario); `tareas.pendientes`: las 4 actividades no completadas más próximas.

**`GET /calendario?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`**: ambos obligatorios, `desde <= hasta`, rango máximo de 62 días (400 si no). Orden: `fecha` ascendente.

```json
[ { "fecha": "2026-12-20", "titulo": "Split 18.000 BTU · EQ-100", "tipo": "Mantenimiento" },
  { "fecha": "2026-12-20", "titulo": "Visita técnica", "tipo": "Actividad" },
  { "fecha": "2026-12-22", "titulo": "OT-2474 · Frigorífico La Pampa", "tipo": "Orden" } ]
```

`tipo`: `Mantenimiento`, `Actividad`, `Orden`. Las órdenes `Completada`/`Cancelada` o sin `fecha_prevista` no aparecen; mantenimientos y actividades sí, con cualquier estado.

**`GET /reportes?meses=12`**: `meses` entero de 1 a 24 (defecto 12); acota solo `ingresos_gastos`.

```json
{
  "kpis": { "ordenes_totales": 24, "completadas": 6, "tasa_completitud": 25, "facturado": 3450000, "ticket_promedio": 575000 },
  "ingresos_gastos": [ { "mes": "2026-12-01", "servicios": 6, "ingresos": 3450000, "gastos": 0 } ],
  "ordenes_por_estado": [ { "estado": "Completada", "total": 6 } ],
  "carga_por_tecnico": [ { "id": 3, "nombre": "Diego Ruiz", "ordenes_activas": 5, "rendimiento": 97 } ],
  "servicios_activos": [ { "id": 1, "nombre": "Mantenimiento preventivo A/A", "precio": 180000 } ]
}
```

`ingresos_gastos` trae siempre `meses` filas (ascendente, con ceros). `servicios_activos` va ordenado por nombre.

Errores de todos estos endpoints (mismo formato `{ "error": "..." }`):

| Status | Cuándo |
| --- | --- |
| 400 | Campo faltante, tipo o valor inválido, campo no permitido, FK inexistente o de otra empresa, id inválido, fechas incoherentes |
| 401 | Sin sesión, vencida o usuario suspendido |
| 403 | Usuario sin rol asignado o con cambio de clave pendiente; rol "Solo lectura" en POST/PATCH/DELETE (`No tenés permiso para esta acción`); rol distinto de Administrador en `PATCH /empresa` (mismo texto) |
| 404 | `:id` inexistente o de otra empresa: `No se encontró el registro` |
| 409 | Código/RUC/vínculo duplicado o borrado de un registro referenciado. Productos y equipos (el código se genera en el servidor): `Ya existe un producto con ese código, intentá de nuevo` / `Ya existe un equipo con ese código, intentá de nuevo` |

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
5. **403:** mostrar el mensaje que trae `error` y **no cerrar sesión**. Solo un 401 lleva al login. Responde 403 un usuario sin rol, un "Solo lectura" que intenta escribir (POST/PATCH/PUT/DELETE) y un rol distinto de Administrador en `PATCH /empresa` (ver sección 9).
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

- **Restricción por rol:** el perfil trae `rol`. "Solo lectura" recibe 403 en toda escritura y `PATCH /empresa` exige Administrador (ambos con `No tenés permiso para esta acción`); el resto de la matriz está pendiente y cualquier otro rol con rol asignado puede usar todo lo demás.
- **Endpoints de negocio pendientes:** `usuarios` (alta, roles, cambiar-clave, restablecer), gastos y notificaciones. Los demás están en la sección 4.7.
- **Cambio y recuperación de contraseña:** no hay columna `cambiar_clave` en la base, así que el campo es siempre `false` y no hay ruta para cambiar la clave. El 403 por cambio de clave pendiente (`Tenés que cambiar tu contraseña antes de continuar`) no se activa hasta que exista esa columna.
- **Refresh de token.**
- **Alta de usuarios adicionales, edición de perfil y suspensión** desde la API.
