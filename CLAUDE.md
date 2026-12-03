# CLAUDE.md

Proyecto: Astro 7 + Tailwind 4 + GSAP + Chart.js. Se despliega en GitHub Pages con `base: "/normal-a-binomial"`.

## Reglas

1. **Servidor:** no levantes ni detengas ningún servidor. El dev server ya corre en http://localhost:4321 y la página está en http://localhost:4321/normal-a-binomial/ (también `/lanzar` y `/en-vivo`). Si cambias `astro.config.mjs`, Astro se reinicia solo: no lo gestiones tú.
2. **Git:** no hagas commit ni push. El usuario revisa y hace los commits.
3. **Alcance:** rediseño solo visual, pantalla por pantalla, en la rama `rediseno/simulador`. Ahora SOLO `/en-vivo` (`src/pages/en-vivo.astro`, `src/scripts/liveDashboardApp.ts`, `src/scripts/liveChart.ts`). `/` y `/lanzar` ya están terminadas: no las modifiques salvo para extraer código compartido, sin cambiar su aspecto ni su comportamiento. No toques la lógica estadística (`src/utils/stats.ts`) salvo que la tarea lo pida expresamente.
4. **Hooks del JS:** conserva todos los `id` y `data-*` que usan `src/scripts/simulatorApp.ts`, `src/scripts/simulatorChart.ts`, `src/scripts/lanzarApp.ts`, `src/scripts/coinAnimator.ts`, `src/scripts/liveDashboardApp.ts` y `src/scripts/liveChart.ts`. Si renombras alguno, actualiza el script en el mismo cambio. No cambies el contenido ni el momento del envío de datos de `src/services/roundsService.ts` (`submitRound`).
5. **Tipografía fija:** Fira Sans (interfaz y títulos) y Fira Code (datos, números y fórmulas). No introducir otra familia.
6. **Color:** verde, ámbar y rojo se reservan para el semáforo de `/`; en `/lanzar`, además para el resultado de cada tirada (verde = cara = éxito, rojo = sello = fracaso) y para el veredicto de fin de ronda (verde/ámbar/rojo); y en `/en-vivo`, además para el veredicto de cada ronda recibida (mismo criterio por desviaciones estándar que en `/lanzar`). Ningún otro elemento usa esos colores. Nunca por solo color: siempre ícono (✓ / ✕) y texto.
7. **Accesibilidad:** contraste WCAG AA, respetar `prefers-reduced-motion`, foco visible, objetivos táctiles de al menos 44px y nunca comunicar estado solo con color.
8. **Animación:** solo `transform` y `opacity` (GSAP), siguiendo las skills `gsap-*` instaladas.
9. **Idioma:** la interfaz va en español.
10. **Verificación visual:** ahorra recursos. Primero verifica con métricas del DOM y JavaScript en el navegador (tamaños, scrollHeight, estilos calculados, tiempos). Haz capturas SOLO al final de cada tarea, pocas y con scale 0.4-0.5. No uses el navegador en cada iteración. Si no puedes ver el navegador, dilo y no lo des por verificado.
11. **Cierre de cada tarea:** resumen corto de qué cambió, qué verificaste y qué NO pudiste verificar.
12. **Datos:** el almacenamiento de rondas es Firestore (colección `rounds`) y va SIEMPRE a través de `src/services/roundsService.ts`, la ÚNICA frontera. No cambies sus exports ni sus firmas (se pueden añadir exports nuevos y parámetros opcionales compatibles hacia atrás; no se elimina ni renombra ningún export existente: si dejan de usarse, se marcan `@deprecated`). Ningún otro archivo importa `firebase/firestore`. La sesión del docente (Google) vive en `src/services/authService.ts`. Firebase se importa de forma diferida para que `/` no lo cargue. Las rondas simuladas llevan `simulada: true` y solo las crea el docente.
13. **Secretos:** la configuración web de Firebase (`src/config/firebase.ts`) es pública por diseño y puede estar en el repositorio. Nunca guardes claves de servicio, tokens de CLI, contraseñas ni el correo del docente (este solo vive en las reglas publicadas en la consola).
