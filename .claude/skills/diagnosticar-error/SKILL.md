---
name: diagnosticar-error
description: Diagnóstico sistemático de un error en GESNOVA — ubicar si está en el front, la sesión, el proxy /api/ords, el build, la red, ORDS o el paquete PL/SQL — antes de corregir. Usar cuando Jose diga "no funciona", "da error", "no se ve", "no guarda", "me saca del login" o pegue un mensaje ORA-/HTTP. Versión de este repo de debugging-systematic.
---

# Diagnosticar un error

Primero ubicar la capa; después corregir. No proponer un arreglo sin evidencia de la causa.

## 0. ¿De qué capa hablamos?

- **Front → proxy → ORDS**: las pantallas llaman a `/api/ords/*` (`src/lib/api.ts`); la ruta
  de servidor `src/routes/api/ords/$.ts` reenvía a `ORDS_URL`. La sesión vive en
  `sessionStorage`/`localStorage` (`gesnova:session`, `src/lib/auth.ts`).
- **Backend**: `database/*.sql` corridos a mano en APEX. ¿Se corrió el script? ¿En qué orden?
  (Solo Jose lo sabe: preguntar.)

## 1. Reproducir

Pantalla, rol del usuario, datos, pasos, celular o escritorio, claro u oscuro. Pedir el mensaje
exacto, el status HTTP y, si hay red, la pestaña Red de DevTools.

## 2. Mapa de síntomas frecuentes

| Síntoma | Capa probable | Dónde mirar |
| --- | --- | --- |
| 502 "No se pudo conectar…" / 504 "tardó demasiado" | Proxy | `src/routes/api/ords/$.ts` no llega a ORDS: `ORDS_URL`, red o ORDS caído |
| 400 "Ruta inválida" | Proxy | La ruta pedida tiene `.`, `..`, `\`, `?` o `#` en un segmento |
| Todo error llega como 200 con `{"error"}` | ORDS | `OWA_UTIL.STATUS_LINE` no fija el status (pendiente de confirmar en vivo) |
| Pantalla en blanco / "Not found" en una ruta nueva | Router | `routeTree.gen.ts` sin regenerar: correr `npm run dev` o `npm run build` |
| Error de hidratación / `localStorage is not defined` | SSR | Acceso a `window`/`localStorage` fuera de `useEffect` (TanStack Start renderiza en el servidor) |
| Página corrida de costado en celular | CSS | Tabla sin la versión en tarjetas bajo `md`, o ancho fijo |
| 401 "Sesión no iniciada" | API | Falta el header `X-Gesnova-Token` |
| 401 "Sesión vencida o inválida" | API | Token vencido (8 h / 30 días) o sesión cerrada por cambio de contraseña o suspensión |
| 403 "Tenés que definir tu contraseña…" | API | Sesión con contraseña provisoria: falta `POST auth/clave` |
| 403 "Tu rol no permite modificar datos" | API | Rol fuera de la lista blanca de `PKG_API.SESION` |
| 400 "No existe en … el id …" | API | `PKG_API.PROPIO`: la referencia es de otra empresa o no existe |
| 404 en un endpoint | Despliegue backend | `gesnova_api.sql` no se corrió, o el handler no está en el módulo |
| 409 "Ya existe…" / "tiene registros asociados" | Datos | Único por empresa o FK hija (`ERROR_HTTP`) |
| 429 | Concurrencia | `ORA-00054`: otro pedido bloquea la fila |
| 500 "Error interno (ORA-…)" | PL/SQL | Error no traducido por `ERROR_HTTP`: buscar el código |
| Verificación final con objetos inválidos | PL/SQL | `USER_ERRORS` del paquete |
| Tablas vacías después de correr un script | Script | Una versión vieja de `gesnova_oracle.sql` (con `DROP TABLE ... PURGE`) se reejecutó; la actual ya no borra |

## 3. Hipótesis y evidencia

Listar hipótesis ordenadas por probabilidad, con la evidencia a favor y en contra de cada una
y qué prueba (de solo lectura) la descarta. Leer las dos puntas: la pantalla de `src/` y el
paquete en `database/gesnova_api.sql`.

## 4. Entregar

Causa raíz (o la más probable, marcada como tal), evidencia, corrección propuesta y quién la
hace (frontend, backend, Jose en APEX), y cómo verificar que quedó resuelto.
