---
name: seguridad-app
description: Checklist de seguridad del backend NestJS + PostgreSQL de GESNOVA. Usar al revisar autenticación, sesiones, SQL, secretos, CORS o datos de varias empresas.
---

# Seguridad de la aplicación

Revisión defensiva del backend NestJS. No ejecutar pruebas activas contra Neon ni
contra producción sin autorización explícita.

## Autenticación y sesiones

- [ ] Contraseñas hasheadas con bcrypt; nunca guardar ni registrar texto plano.
- [ ] El login usa el mismo mensaje ante usuario inexistente o contraseña incorrecta.
- [ ] Cinco fallos bloquean 15 minutos.
- [ ] El token aleatorio se devuelve una sola vez; en `gesnova.sesiones` solo se guarda
      su SHA-256.
- [ ] `auth/yo` y `auth/logout` exigen `X-Gesnova-Token`.
- [ ] Las sesiones vencidas no sirven y se eliminan.
- [ ] Un usuario `Suspendido` no entra: `login` (con clave correcta) y `auth/yo` borran sus sesiones.
- [ ] No se registra el token, la contraseña ni `DATABASE_URL`.

## SQL y transacciones

- [ ] Todos los valores dinámicos usan binds `$1`, `$2`, etc.
- [ ] No se interpolan nombres de tabla, columnas ni valores recibidos.
- [ ] Cada escritura relacionada usa una transacción.
- [ ] Toda transacción hace `COMMIT` o `ROLLBACK` y libera el cliente.
- [ ] Los errores de PostgreSQL no se devuelven al cliente.

## Aislamiento entre empresas

- [ ] Ningún endpoint acepta `empresa_id` del cliente.
- [ ] Cada consulta de datos usa la empresa de la sesión autenticada.
- [ ] Las operaciones sobre usuarios, clientes y demás recursos filtran por empresa.
- [ ] Los identificadores de otra empresa responden 404, no el registro.

## API y configuración

- [ ] CORS solo permite los orígenes configurados en `CORS_ORIGINS`.
- [ ] Helmet está activo.
- [ ] `ValidationPipe` rechaza propiedades no permitidas.
- [ ] `.env` está ignorado y no se registra en Git.
- [ ] `DATABASE_URL` solo vive en el entorno del servidor.
- [ ] Ningún secreto (`DATABASE_URL`, credenciales) llega al frontend ni a sus variables.
- [ ] Las dependencias sensibles se revisan con `npm audit --omit=dev`.

## Decisiones conocidas

- bcrypt se usa para contraseñas; el token de sesión se guarda como SHA-256.
- El token viaja en `X-Gesnova-Token`, no en una cookie.
- El backend actual solo implementa registro, login, perfil y logout. La autorización
  por rol y los endpoints de negocio deben agregarse antes de publicar datos reales.

## Formato del hallazgo

Severidad · archivo:línea · entrada controlada por el atacante · impacto · mitigación.
