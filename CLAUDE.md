# CLAUDE.md

Proyecto: Astro 7 + Tailwind 4 + GSAP + Chart.js. Se despliega en GitHub Pages con `base: "/normal-a-binomial"`.

## Reglas

1. **Servidor:** no levantes ni detengas ningún servidor. El dev server ya corre en http://localhost:4321 y la página está en http://localhost:4321/normal-a-binomial/ (también `/lanzar` y `/en-vivo`). Si cambias `astro.config.mjs`, Astro se reinicia solo: no lo gestiones tú.
2. **Git:** no hagas commit ni push. El usuario revisa y hace los commits.
3. **Alcance:** rediseño solo visual, pantalla por pantalla. Ahora SOLO `/lanzar` (`src/pages/lanzar.astro`, `src/scripts/lanzarApp.ts`, `src/scripts/coinAnimator.ts`, `src/components/Coin3D.astro`). `/` ya está terminada: no la modifiques salvo para extraer código compartido, sin cambiar su aspecto ni su comportamiento. No toques la lógica estadística (`src/utils/stats.ts`) salvo que la tarea lo pida expresamente.
4. **Hooks del JS:** conserva todos los `id` y `data-*` que usan `src/scripts/simulatorApp.ts`, `src/scripts/simulatorChart.ts`, `src/scripts/lanzarApp.ts` y `src/scripts/coinAnimator.ts`. Si renombras alguno, actualiza el script en el mismo cambio. No cambies el contenido ni el momento del envío de datos de `src/services/roundsService.ts` (`submitRound`).
5. **Tipografía fija:** Fira Sans (interfaz y títulos) y Fira Code (datos, números y fórmulas). No introducir otra familia.
6. **Color:** verde, ámbar y rojo se reservan para el semáforo de `/` y, en `/lanzar`, además para el resultado de cada tirada (verde = cara = éxito, rojo = sello = fracaso) y para el veredicto de fin de ronda (verde/ámbar/rojo). Ningún otro elemento usa esos colores. Nunca por solo color: siempre ícono (✓ / ✕) y texto.
7. **Accesibilidad:** contraste WCAG AA, respetar `prefers-reduced-motion`, foco visible, objetivos táctiles de al menos 44px y nunca comunicar estado solo con color.
8. **Animación:** solo `transform` y `opacity` (GSAP), siguiendo las skills `gsap-*` instaladas.
9. **Idioma:** la interfaz va en español.
10. **Verificación visual:** ahorra recursos. Primero verifica con métricas del DOM y JavaScript en el navegador (tamaños, scrollHeight, estilos calculados, tiempos). Haz capturas SOLO al final de cada tarea, en dos tamaños (390x844 y 1366x768) y con scale 0.5. No uses el navegador en cada iteración. Si no puedes ver el navegador, dilo y no lo des por verificado.
11. **Cierre de cada tarea:** resumen corto de qué cambió, qué verificaste y qué NO pudiste verificar.
