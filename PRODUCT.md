# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Estudiantes de ingeniería en un curso de Probabilidad y Estadística. Dos escenas reales:

- **Clase proyectada:** el docente maneja el simulador en una laptop conectada a un proyector; el grupo lee números y la gráfica a distancia.
- **Celular:** cada estudiante abre el simulador en su teléfono para explorar parámetros por su cuenta y para participar en el experimento colectivo (`/lanzar`).

El trabajo que hacen: entender cuándo y qué tan bien la distribución Normal aproxima a una Binomial, y verificarlo con números concretos.

## Product Purpose

Simulador educativo interactivo de la aproximación Normal a la Binomial. Permite fijar n, p y k, elegir el tipo de probabilidad y comparar el valor exacto binomial con la aproximación normal, con y sin corrección por continuidad. El éxito es que el estudiante vea en segundos si la aproximación es válida, cuánto se equivoca y por qué.

## Positioning

No es una calculadora ni un dashboard: es un instrumento de laboratorio para una sola pregunta. Junta en una pantalla las condiciones de validez (semáforo), los parámetros μ y σ con el puntaje Z, la gráfica superpuesta (barras binomiales + curva normal + área sombreada) y el comparador de precisión (exacta vs. con CC vs. sin CC, con el error absoluto). Además conecta con un experimento colectivo real en el aula (lanzamientos de moneda que alimentan una distribución empírica en vivo).

## Operating Context

- `/` — simulador principal (presets, sliders de n, p, k, interruptor de corrección por continuidad, semáforo de condiciones np ≥ 5 y nq ≥ 5, tarjeta de μ, σ y Z, gráfica, comparador de precisión, tarjeta del estudio de referencia "Bartos").
- `/lanzar` — cada estudiante lanza una moneda 20 veces desde su celular y envía su ronda.
- `/en-vivo` — tablero proyectado que acumula las rondas del salón (QR para unirse, gráfica colectiva, exportación CSV).
- Uso en vivo frente a un grupo: estabilidad y legibilidad a distancia pesan más que la expresión.
- Despliegue estático en GitHub Pages (`base: /normal-a-binomial`). Astro 7 + Tailwind 4 + GSAP + Chart.js.

## Capabilities and Constraints

- La lógica estadística vive en `src/utils/stats.ts` y no se toca en tareas visuales.
- Los scripts dependen de `id` y `data-*` concretos del marcado; deben conservarse.
- Tipografía fija: Fira Sans (interfaz y títulos) y Fira Code (datos, números y fórmulas). No se introduce otra familia.
- Verde, ámbar y rojo se reservan exclusivamente para el semáforo de condiciones; ningún otro elemento los usa.
- Interfaz en español.
- Plan: tras el rediseño, conectar Firebase como almacenamiento compartido de las rondas, detrás de `src/services/roundsService.ts` (hoy localStorage + BroadcastChannel), y sustituir el candado local del docente por Firebase Auth con reglas de seguridad del servidor. La configuración y las claves no se guardan en el repositorio (será público).
- Abierto (no decidido): `stats.ts` evalúa hoy las condiciones de forma binaria (válida / no válida). Qué dispara el estado ámbar del semáforo está por definir.

## Brand Commitments

- Tono: preciso, sobrio, de laboratorio. En español.
- Anti-referencias explícitas: dashboards SaaS genéricos, degradados índigo/morado, glassmorphism, neón gamer, tarjetas anidadas, íconos redondos sobre cada título.

## Evidence on Hand

- Presets y caso de estudio "Bartos" definidos en `src/scripts/simulatorApp.ts` y `src/pages/index.astro`.
- No hay testimonios, métricas de uso ni datos de aula guardados; no se deben inventar.

## Product Principles

1. **La gráfica es la protagonista.** Todo lo demás la explica o la controla.
2. **Los números se leen de un vistazo**, también proyectados al fondo del salón.
3. **El estado nunca depende solo del color:** cada condición lleva texto e ícono además del semáforo.
4. **Estabilidad antes que espectáculo:** nada se mueve sin explicar un cambio, y todo respeta `prefers-reduced-motion`.
5. **Honestidad numérica:** se muestra el error de la aproximación, no solo el resultado.

## Accessibility & Inclusion

- Contraste WCAG AA (texto); elementos gráficos y de interfaz ≥ 3:1.
- Respetar `prefers-reduced-motion`.
- Foco visible en todos los controles.
- Objetivos táctiles de al menos 44 px (uso en celular).
- Nunca comunicar estado solo con color (semáforo con ícono y texto, apto para daltonismo).
