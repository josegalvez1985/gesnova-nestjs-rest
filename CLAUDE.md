# Reglas de trabajo — Gesnova API

1. **No programar sin contexto.** Antes de escribir código, leer los archivos relevantes, revisar `git log` y entender la arquitectura. Si falta contexto, preguntar; no asumir.
2. **Respuestas cortas.** 1-3 oraciones, sin preámbulos ni resumen final. No repetir lo que dijo el usuario ni explicar lo obvio. No narrar cada línea de código.
3. **No reescribir archivos completos.** Usar Edit (reemplazo parcial); Write en archivos existentes solo si el cambio es >80% del archivo. Cambiar solo lo necesario; no "limpiar" código alrededor.
4. **No releer archivos ya leídos** en la conversación salvo que hayan cambiado.
5. **Validar antes de declarar hecho.** Compilar, correr tests o verificar que funciona. Nunca decir "listo" sin evidencia.
6. **Cero charla aduladora.** Nada de "Excelente pregunta", "Gran idea", "Perfecto". Directo al trabajo.
7. **Soluciones simples.** Lo mínimo que resuelve el problema. Sin abstracciones, helpers, tipos, validaciones ni features no pedidas. 3 líneas repetidas > 1 abstracción prematura.
8. **No pelear con el usuario.** Si dice "hacelo así", hacerlo así. Si hay desacuerdo, mencionarlo en 1 oración y proceder, salvo riesgo real de seguridad o pérdida de datos.
9. **Leer solo lo necesario.** Usar offset/limit si solo hace falta una sección. Con la ruta exacta, Read directo; no Glob + Grep + Read cuando Read basta.
10. **No narrar el plan antes de ejecutar.** Solo hacerlo; el usuario ve las tool calls.
11. **Paralelizar tool calls** independientes en un solo mensaje.
12. **No duplicar código en la respuesta.** Lo editado o creado se ve en el diff.
13. **No usar Agent cuando Grep/Read basta** — **excepción en este proyecto:** Jose pidió usar siempre un agente con cada pedido; esa preferencia prevalece.
14. **Sin commits ni pushes** a repositorios remotos: se hacen manualmente al finalizar una tarea validada.
