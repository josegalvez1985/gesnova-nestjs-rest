---
name: documentar-cambios
description: Dónde y cómo documentar cambios en el backend NestJS + PostgreSQL de GESNOVA.
---

# Documentar cambios

## Dónde va cada cosa

| Cambio | Dónde |
| --- | --- |
| Estado general, configuración o próximos pasos | `README.md` |
| Endpoint nuevo o cambiado | `README.md` y comentarios del controlador |
| DTO, validación o respuesta | `src/auth/dto/auth.dto.ts` o el archivo correspondiente |
| Regla de autenticación o sesión | `src/auth/auth.service.ts` y `README.md` |
| Cambio de modelo PostgreSQL | `database/gesnova_postgres.sql` y el archivo Oracle equivalente si aplica |
| Cómo validar | `.claude/skills/validar-cambios/SKILL.md` |
| Decisión de seguridad | `.claude/skills/seguridad-app/SKILL.md` |

No crear archivos de documentación nuevos sin pedido.

## Estilo

- Español directo y sin promesas que no estén probadas.
- Fechas absolutas `dd/mm/aaaa`.
- Explicar el porqué y la alternativa descartada cuando sea relevante.
- Distinguir lo escrito de lo probado.
- No incluir secretos, cadenas completas de conexión ni tokens.
- Usar rutas relativas en enlaces Markdown y backticks para rutas, comandos,
  endpoints y objetos.

## Verificación

- Cada ruta, comando, paquete, endpoint y nombre de archivo existe.
- Los ejemplos de `.env` solo muestran nombres de variables.
- `README.md` describe el estado actual, no el estado inicial.
- Las guías internas reflejan las mismas reglas que el código.
