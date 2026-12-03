# CLAUDE.md

Proyecto: Astro 7 + Tailwind 4 + GSAP + Chart.js. Se despliega en GitHub Pages con `base: "/normal-a-binomial"`.

## Reglas

1. **Servidor:** no levantes ni detengas ningún servidor. El dev server ya corre en http://localhost:4321 y la página está en http://localhost:4321/normal-a-binomial/ (también `/lanzar` y `/en-vivo`). Si cambias `astro.config.mjs`, Astro se reinicia solo: no lo gestiones tú.
2. **Git:** no hagas commit ni push. El usuario revisa y hace los commits.
3. **Alcance:** rediseño solo visual, pantalla por pantalla. Ahora SOLO `/` (`src/pages/index.astro`). No toques la lógica estadística (`src/utils/stats.ts`) salvo que la tarea lo pida expresamente.
4. **Hooks del JS:** conserva todos los `id` y `data-*` que usan `src/scripts/simulatorApp.ts` y `src/scripts/simulatorChart.ts`. Si renombras alguno, actualiza el script en el mismo cambio.
5. **Tipografía fija:** Fira Sans (interfaz y títulos) y Fira Code (datos, números y fórmulas). No introducir otra familia.
6. **Color:** verde, ámbar y rojo se reservan solo para el semáforo de condiciones. Ningún otro elemento usa esos colores.
7. **Accesibilidad:** contraste WCAG AA, respetar `prefers-reduced-motion`, foco visible, objetivos táctiles de al menos 44px y nunca comunicar estado solo con color.
8. **Animación:** solo `transform` y `opacity` (GSAP), siguiendo las skills `gsap-*` instaladas.
9. **Idioma:** la interfaz va en español.
10. **Verificación visual:** si puedes usar el navegador, verifica en localhost:4321 a 1366x768, 1920x1080, 1280x720 y 390x844. Si no puedes ver el navegador, dilo y no lo des por verificado.
11. **Cierre de cada tarea:** resumen corto de qué cambió, qué verificaste y qué NO pudiste verificar.
