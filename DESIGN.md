---
name: Normal a Binomial
description: Simulador de laboratorio de la aproximación Normal a la Binomial, sobre papel de probabilidad.
colors:
  surface: "oklch(19.5% 0.026 220)"
  panel: "oklch(23.5% 0.028 220)"
  panel-raised: "oklch(27.5% 0.03 220)"
  line: "oklch(34% 0.028 220)"
  line-strong: "oklch(58% 0.03 220)"
  ink: "oklch(95.5% 0.018 88)"
  ink-muted: "oklch(80% 0.022 85)"
  ink-faint: "oklch(72% 0.02 215)"
  focus: "oklch(95.5% 0.018 88)"
  chart-binomial: "oklch(90% 0.035 85)"
  chart-excluded: "oklch(56% 0.025 222)"
  chart-normal: "oklch(80% 0.125 208)"
  chart-normal-area: "oklch(80% 0.125 208 / 0.26)"
  chart-cutoff: "oklch(95.5% 0.018 88)"
  signal-ok: "oklch(64% 0.17 138)"
  signal-warn: "oklch(88% 0.12 85)"
  signal-fail: "oklch(72% 0.17 10)"
typography:
  title:
    fontFamily: "Fira Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  heading:
    fontFamily: "Fira Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0.005em"
  body:
    fontFamily: "Fira Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0.005em"
  label:
    fontFamily: "Fira Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.45
    letterSpacing: "0.025em"
  note:
    fontFamily: "Fira Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0.01em"
  micro:
    fontFamily: "Fira Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.03em"
  value:
    fontFamily: "Fira Code, ui-monospace, monospace"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.15
    fontFeature: "\"tnum\" 1, \"liga\" 0, \"calt\" 0"
  data:
    fontFamily: "Fira Code, ui-monospace, monospace"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.01em"
    fontFeature: "\"tnum\" 1, \"liga\" 0, \"calt\" 0"
  reading:
    fontFamily: "Fira Code, ui-monospace, monospace"
    fontSize: "1.25rem"
    fontWeight: 500
    lineHeight: 1.3
    fontFeature: "\"tnum\" 1, \"liga\" 0, \"calt\" 0"
  reading-projector:
    fontFamily: "Fira Code, ui-monospace, monospace"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.3
    fontFeature: "\"tnum\" 1, \"liga\" 0, \"calt\" 0"
  display:
    fontFamily: "Fira Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.15
  display-lg:
    fontFamily: "Fira Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 600
    lineHeight: 1.15
rounded:
  mark: "2px"
  control: "6px"
  panel: "10px"
  pill: "9999px"
spacing:
  base: "4px"
  stack: "12px"
  gutter: "16px"
  panel: "20px"
  section: "32px"
  target: "44px"
components:
  scenario:
    backgroundColor: "transparent"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
    height: "{spacing.target}"
  scenario-selected:
    backgroundColor: "{colors.panel-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
  segment:
    backgroundColor: "transparent"
    textColor: "{colors.ink-muted}"
    typography: "{typography.data}"
    rounded: "{rounded.control}"
    padding: "0 7px"
    height: "{spacing.target}"
  segment-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
  tray:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "4px"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "{spacing.gutter}"
  signal-notice-warn:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.signal-warn}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "5px 8px"
  signal-notice-fail:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.signal-fail}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "5px 8px"
---

# Design System: Normal a Binomial

## Overview

**Creative North Star: "El papel de probabilidad"**

La interfaz es una hoja de papel de probabilidad sobre la que se dibuja un experimento. El fondo es tinta azul con un leve tinte cian y una cuadrícula milimetrada tenue (8 px, cuadro mayor cada 40 px). Encima, en marfil y cian, va lo único que importa: las barras de la binomial, la curva normal y los números que comparan ambas. Todo lo demás es instrumento: controles conocidos, paneles sobrios y ninguna decoración que no explique un dato.

Es una herramienta de operación, pensada para proyectarse en clase y para usarse en el celular. En escritorio es una cabina de una sola pantalla (100dvh, sin scroll) con la gráfica en el centro y el mayor espacio posible. En móvil es una columna que se lee de arriba abajo. La densidad es alta pero ordenada: cifras en Fira Code tabular, etiquetas cortas y separadores finos en lugar de cajas dentro de cajas.

El color tiene significado o no aparece. Marfil es la binomial y el texto, cian es la normal, y verde/ámbar/rojo existen solo para el semáforo de condiciones de "/", en "/lanzar" para el resultado de cada tirada y el veredicto de fin de ronda, y en "/en-vivo" para las condiciones n·p y el veredicto de cada ronda recibida.

**Key Characteristics:**
- Fondo de papel milimetrado en tinta azul-cian; paneles un escalón más claros.
- Gráfica protagonista y estable: ningún cambio de estado altera su tamaño.
- Fira Sans para interfaz y títulos; Fira Code para datos, números y fórmulas.
- Semáforo de tres niveles con ícono + texto + color, nunca solo color.
- Movimiento solo para anunciar un cambio de estado; nada se mueve en reposo.

## Colors

Una paleta de tinta oscura y marfil cálido, con un único acento cian que pertenece a la curva normal y un semáforo reservado.

### Primary
- **Cian Normal** (oklch(80% 0.125 208) · #3BD4E8): la curva normal, su área (al 26 %), la expresión P(Y …) y el equivalente normal. Es el color de la aproximación; no es color de marca ni de botones.

### Secondary
- **Marfil Binomial** (oklch(90% 0.035 85) · #E9DDC4): barras binomiales incluidas en el evento y la expresión P(X …).
- **Gris Pizarra Excluido** (oklch(56% 0.025 222) · #65787F): barras fuera del evento; 3.6:1 sobre el panel, atenuadas pero legibles.

### Tertiary (semáforo, uso exclusivo)
- **Verde Condición** (oklch(64% 0.17 138) · #52A32F): min(n·p, n·(1−p)) ≥ 10.
- **Ámbar Justo** (oklch(88% 0.12 85) · #FCD176): entre 5 y 10.
- **Coral Incumplido** (oklch(72% 0.17 10) · #FB718C): por debajo de 5.

### Neutral
- **Tinta Profunda** (oklch(19.5% 0.026 220) · #06181D): fondo de página bajo la cuadrícula.
- **Panel Tinta** (oklch(23.5% 0.028 220) · #0E2127): marco de la gráfica, paneles y barra de sliders.
- **Panel Elevado** (oklch(27.5% 0.03 220) · #162B32): escenario seleccionado, hover y tooltip.
- **Línea** (oklch(34% 0.028 220) · #273C42): separadores y bordes decorativos.
- **Línea Firme** (oklch(58% 0.03 220) · #677F87): bordes de control, pista de los sliders y ejes (3.9:1).
- **Marfil Tinta** (oklch(95.5% 0.018 88) · #F5F0E3): texto principal, foco, interruptor activo y línea de corte. Nunca blanco puro.
- **Marfil Apagado** (oklch(80% 0.022 85) · #C4BDAE): texto secundario y etiquetas.
- **Gris Niebla** (oklch(72% 0.02 215) · #97A8AC): notas, rangos de sliders y leyenda (6.7:1 sobre el panel).

### Named Rules
**The Reserved Signal Rule.** Verde, ámbar y rojo solo existen en el semáforo de condiciones y en sus extensiones de aviso (borde del marco, viñeta), en el resultado de tirada y veredicto de «/lanzar», y en «/en-vivo» para el nivel de n·p y n·(1−p) y los chips de veredicto por ronda. Ningún botón, error de precisión ni etiqueta los usa.

**The Projected Text Rule («/en-vivo»).** El texto principal de la pantalla proyectada va a ≥ 7:1 (AAA, el proyector lava el color): ink y ink-muted sí; ink-faint (6.7:1) no se usa para texto ni para los números de los ejes. Suelo de 14 px para leyenda, ticks y claves; 16 px para etiquetas y cuerpo.

**The Meaning-or-Absence Rule.** Si un color no corresponde a una serie de la gráfica o a un estado del semáforo, el elemento usa la escala de tinta y marfil.

**The Contrast Floor Rule.** Todo texto ≥ 4.5:1 sobre surface, panel y panel-raised; marcas de la gráfica y bordes de control ≥ 3:1. El área normal (1.8:1) es la única excepción, porque su borde es la curva (9.3:1).

## Typography

**Display Font:** Fira Sans (con ui-sans-serif, system-ui)
**Body Font:** Fira Sans
**Label/Mono Font:** Fira Code (con ui-monospace), sin ligaduras y con cifras tabulares

**Character:** una sans humanista y técnica para leer la interfaz, y una monoespaciada para todo lo que es medida. La regla es funcional: si es un número, una fórmula o una expresión de probabilidad, va en Fira Code.

### Hierarchy
- **Title** (600, 1.75rem, 1.2): el h1 centrado de la pantalla, con wrap balanceado.
- **Heading** (600, 1.125rem, 1.35): expresiones P(X ≤ k) ≈ P(Y ≤ k + 0.5) en la cabecera del marco.
- **Body** (400, 1rem, 1.6): texto corrido; 16 px mínimo.
- **Label** (600, 0.8125rem, 0.025em): nombres de slider, títulos de panel, escenarios, texto del semáforo y error del comparador.
- **Note** (400, 0.875rem, 1.6): definiciones (μ = n·p), títulos de fila del comparador, segmentos de evento.
- **Micro** (600, 0.75rem, 0.03em): leyenda, rangos, etiquetas de estado; suelo absoluto de 12 px.
- **Value** (Fira Code 600, 1.375rem; 1.75rem en ≥1600×900): n, p, k, porcentajes y Z.
- **Data** (Fira Code 500, 0.9375rem): valores de lectura secundarios (μ, σ, n·p).
- **Reading** (Fira Code 500, 1.25rem; 1.5rem en ≥1600×900): escala de lectura a distancia de «/en-vivo»: expresiones P(X ≤ k) ≈ P(Y ≤ k + 0.5) y el valor de k.
- **Display** (Fira Sans 600, 2rem) y **Display-lg** (2.5rem): techos de los textos fluidos de «/en-vivo» (estado vacío y título del QR ampliado, con `clamp`). Los números de indicador y de comparación usan variables propias de la página (2.75 → 3.5rem, 3.25 → 4.5rem, 1.75 → 2.25rem en el paso de proyector).

### Named Rules
**The Measured Mono Rule.** Fira Code solo para datos, números y fórmulas; nunca como disfraz "técnico" de un texto.

**The Dark Compensation Rule.** Sobre fondo oscuro, la letra pequeña gana un peso y algo de tracking: label y micro van a 600, el interlineado de cuerpo sube a 1.6.

**The Projector Step Rule.** En pantallas ≥1600×900 crecen los números de lectura (value 1.75rem, semáforo 16 px, ejes de la gráfica 14 px; en «/en-vivo» ejes 16 px, títulos de eje 18 px, etiquetas 18 px y QR de esquina 8.5rem); la estructura no cambia.

**The Number Format Rule («/en-vivo»).** Decimales con punto, como en las fórmulas (9.89, 84.67 %, Z = 1.12); por eso los miles se agrupan con espacio fino de no separación («3 000»), nunca con punto. Las diferencias llevan signo menos tipográfico (−0.05), no guion.

## Layout

Base de 4 px con pasos con nombre: stack 12, gutter 16, panel 20, section 32 y target 44 (objetivo táctil mínimo).

- **Escritorio (≥1280×700):** cabina de 100dvh con `overflow: hidden`, sin scroll de página.
  - Rejilla de cuatro columnas: lateral izquierdo (13.5rem – min(16vw, 20rem)), centro flexible, columna fija de 18rem para semáforo y corrección, y lateral derecho.
  - Filas: título, escenarios, cabecera del marco (mínimo 6rem, para que el aviso del semáforo no mueva la gráfica), gráfica (1fr), pie del marco y barra de sliders.
  - La tarjeta de Bartoš comparte el área izquierda anclada abajo y nunca redimensiona la gráfica.
- **Cabina estrecha (1024–1279):** una sola columna lateral a la derecha, con parámetros arriba y comparador abajo. Bartoš sustituye temporalmente al comparador.
- **Tablet (768–1023) y escritorio bajo (<700 px de alto):** dos columnas con scroll de página.
- **Móvil (<768):** una columna en este orden:
  1. título
  2. escenarios (fila deslizable centrada en el seleccionado)
  3. gráfica (≥55dvh)
  4. semáforo
  5. sliders
  6. evento
  7. corrección
  8. parámetros
  9. comparador
- **Scroll solo dentro de la gráfica:** el lienzo crece 12 px por barra cuando no cabe, y una copia del eje Y queda fija al desplazar.

**Cabina proyectable «/en-vivo» (≥1024×700):** 100dvh sin scroll, rejilla de tres columnas (`auto | 1fr | clamp(18rem, 22vw, 28rem)`).
  - Filas: cabecera mínima, franja de indicadores, gráfica (1fr), barra de controles y tira de últimas rondas.
  - El QR ocupa la esquina inferior izquierda (columna `auto`) junto a controles y tira; el lateral derecho abarca gráfica, controles y tira con `contain: size`, para que su contenido no reparta altura a las filas.
  - La barra de controles pasa a dos o tres filas cuando no cabe (1024–1366 px); nunca se solapa.
  - Bajo 1024 px de ancho o 700 px de alto: una columna con scroll (título, indicadores 2×2, gráfica ≥ 55dvh, controles, verificación, rondas, QR).

**The Stable Instrument Rule.** Ningún cambio de estado (nivel del semáforo, escenario, corrección, n = 100) cambia el tamaño de la gráfica: las filas variables reservan su altura.

## Elevation & Depth

Sistema plano, sin sombras. La profundidad se expresa por tono: el fondo de tinta y la cuadrícula al fondo, los paneles un escalón más claros (panel) y el estado seleccionado o hover otro escalón (panel-raised). Los laterales usan el panel al 70 % para que el papel milimetrado se intuya debajo. El único "brillo" es un degradado radial cian al 9 % detrás de la gráfica, y la capa de borde del semáforo, que solo aparece durante un aviso.

**The Flat-By-Default Rule.** Nada proyecta sombra. Si algo necesita separarse, sube un escalón de tono o gana un borde de línea.

## Shapes

Esquinas pequeñas y precisas, de instrumento y no de app de consumo. Escala de tres pasos:
- **Marca** (2 px): barras de la gráfica, etiquetas y muestras de la leyenda.
- **Control** (6 px): botones, segmentos, escenarios y el aviso del semáforo.
- **Panel** (10 px): paneles, marco de la gráfica y bandejas de segmentos.

Las bandejas cumplen radio interno + relleno = radio externo (6 + 4 = 10). Solo el interruptor y la pista del slider son píldoras completas (pill, 9999px). Los bordes son de 1 px; nunca hay una barra de color en un solo lado.

## Components

### Selector de escenarios
Una bandeja segmentada (fondo surface, borde línea, radio panel, relleno 4 px) con tres botones de alternancia (`aria-pressed`).
- **Botón:** nombre en label 600, etiqueta mono micro con borde de línea firme y, cuando cabe, el detalle «n = … · p = …».
- **Seleccionado:** fondo panel-raised, borde línea firme y texto marfil.
- **Hover:** fondo panel y borde línea.
- **Activo:** escala 0.98.
- **Foco:** anillo marfil de 2 px hacia dentro (−3 px).
- **Móvil:** fila deslizable con ajuste al centro.

### Segmentos de evento
Cinco botones de alternancia en bandeja (P(X = k), ≤, <, ≥, >).
- **Seleccionado:** relleno marfil con texto tinta, el contraste más alto de la pantalla para un estado activo.
- **Móvil:** muestran solo el operador (= k, ≤ k …) con `aria-label` completo, bajo el rótulo «Evento P(X ⋯ k)».

### Interruptor de corrección
Botón `role="switch"` de 44 px de alto con texto «Corrección ±0.5», pista píldora de 44×24 y un estado textual al lado (ACTIVA / INACTIVA).
- **Activo:** pista marfil y botón tinta.
- **Inactivo:** pista tinta, borde línea firme y botón marfil apagado.

### Sliders
El input mide 44 px de alto con una pista de 6 px en línea firme. El thumb tiene 44 px de área y un disco marfil visible de 20 px con anillo del color del panel. Encima, el valor actual en Fira Code value; debajo, rótulos de rango en micro alineados con el recorrido real del disco.
- **Hover:** el thumb escala a 1.1.
- **Pulsado:** el thumb escala a 0.94.
- **Foco:** anillo marfil.

### Semáforo de condiciones (componente distintivo)
Muestra el estado con ícono SVG (círculo con check, triángulo o círculo con aspa), mensaje y valores n·p / n·(1−p) con su píldora de umbral (≥ 10, 5–10, < 5).
- **Ámbar y rojo:** el estado se convierte en aviso con borde del color de estado al 60 % y fondo teñido al 10 %. La caja tiene el mismo relleno en los tres niveles, así que solo cambian los colores.
- **Rojo persistente:** el marco de la gráfica conserva un borde rojo sutil mientras dure.
- **Anuncios:** `aria-live="polite"` para verde y ámbar, `role="alert"` para rojo, solo al cambiar de nivel.

### Lanzar moneda («/lanzar»)
Una columna centrada (máx. 32 rem) en el mismo papel de probabilidad: cabecera delgada, moneda protagonista sin tarjeta, contadores, tira de progreso, veredicto y dock. En 390×844 cabe sin scroll; bajo 700 px de alto se permite scroll antes que apretar la moneda.
- **Moneda:** tamaño único `--coin-size = clamp(11rem, min(78vw, 35dvh), 24rem)` (lado menor de la ventana); grosor, perspectiva, sombra y blur escalan con él. Es tocable solo con `(pointer: coarse)` (`role="button"`, Enter/Espacio); con mouse no es clicable ni cambia el cursor.
- **Contadores:** «Caras» (verde, ✓) y «Sellos» (rojo, ✕) sin caja: etiqueta, número en Fira Code `tabular-nums` y un filete superior del color al 45 %.
- **Tira de progreso:** una lista `ol` de n casillas (n sale de `config/round.ts`). Cara = relleno verde con ✓, sello = relleno rojo con ✕, pendiente en gris tenue, la actual con anillo de marfil de 2 px (`aria-current="step"`). Cada casilla expone «Tirada 3: cara».
- **Dock:** anclado abajo (zona del pulgar, `env(safe-area-inset-bottom)`), botones de 56 px lado a lado: «Lanzar 1 moneda» relleno marfil y «Completar ronda» con contorno. Bajo 640 px usan textos cortos («Lanzar 1», «Completar +N») con el aria-label completo. Encima, el control segmentado de velocidad ×1 / ×1.5 / ×2 (`aria-pressed`, objetivos de 44 px), siempre activo.
- **Ritmo:** una sola línea de tiempo GSAP por ronda; ~0.4 s por tirada a ×1 (≈8 s la ronda), y la velocidad solo cambia `timeScale`. `submitRound` se llama al terminar la animación.
- **Feedback por tirada (~300 ms / velocidad):** halo de color tras la moneda, pulso del contador, casilla con pop 0.8 → 1 y conteo breve. Máximo un halo cada 340 ms (≤ 3 destellos por segundo).
- **Veredicto de fin de ronda:** z = (caras − n·p)/√(n·p·(1−p)). |z| ≤ 1 verde «Resultado típico» (pulso de borde); ≤ 2 ámbar «Resultado algo inusual» (sacudida de 4 px, viñeta a 0.35); > 2 rojo «Resultado muy inusual (más de 2σ)» (sacudida de 10 px, viñeta a 0.55 y borde rojo que se queda hasta la siguiente ronda). Aviso bajo la tira con ícono + texto + «Z = 1.79», de alto reservado (2 líneas). `aria-live="polite"` en verde/ámbar, `role="alert"` en rojo; vibración opcional (30 / 40-60-40 / 80-50-80-50-120 ms) y nunca con movimiento reducido. Reutiliza `signalEffects.ts` (`replay: true`) y la viñeta compartida de `global.css`; se mantiene el aviso unos 2.2 s antes del resumen.
- **Movimiento reducido:** sin sacudida ni escala; borde de color de ~300 ms, el halo pasa a contorno y la moneda cambia de cara con fundido.

### En vivo («/en-vivo»)
Cabina para proyectar en clase (1080p, legible desde el fondo del salón) con la gráfica del salón como protagonista. Mismo papel, tokens y controles que «/».
- **Cabecera mínima:** título, insignia `B(n, p)` (de `src/config/round.ts`) y estado «En vivo» con punto estático (nada se mueve en reposo). El menú del docente es un «⋯» de bajo peso a la derecha.
- **Indicadores:** franja de cuatro celdas sin cajas, separadas por líneas de 1 px; cada celda es un botón que abre su explicación (popover nativo, por clic, nunca por hover) con 1-2 frases y la fórmula. El popover se abre hacia el lado con más sitio, sobre la franja y la cabecera: nunca tapa la gráfica ni el indicador que lo abrió. Sin datos, «—» y la referencia (μ, σ) en Fira Sans.
- **Gráfica:** barras del salón marfil (incluidas) o gris (excluidas), curva Normal cian con el área detrás de las barras (como en «/»), corte punteado con etiqueta; los puntos B(n, p) son anillos huecos y su entrada de leyenda solo aparece cuando están visibles. Ticks en todos los enteros 0…n. Estado vacío: curva tenue y «Esperando la primera ronda…» con pulso suave, sin tarjeta.
- **Controles:** corte k (slider ≥ 10rem), segmentos de evento y corrección ±0.5, con el mismo lenguaje que «/».
- **Verificación (lateral):** n·p y n·(1−p) con ícono + nivel en texto; «Empírica del salón» como protagonista, con «±x pts frente a la exacta» debajo; luego Binomial exacta, Normal con CC y sin CC, cada una con su |Δ exacta| (significado fijo). La aproximación activa lleva «· en uso»; la otra baja a marfil apagado. Sin cajas anidadas.
- **Últimas rondas:** tira de hasta 24 chips, la más reciente a la derecha. Cada chip: número de caras en Fira Code, ícono ✓ (|z| ≤ 1) / ▲ (≤ 2) / ✕ (> 2) y borde del color del veredicto de `roundVerdict.ts`; clave visible junto al rótulo. Anuncio `aria-live` como máximo cada 5 s.
- **QR:** uno solo, en la esquina, blanco con zona de silencio de 4 módulos. Al pulsarlo crece desde la esquina hasta min(70dvh, 70vw) (FLIP) en un diálogo con foco atrapado. Aviso con ícono y texto si el origen es local.
- **Llegada de rondas:** detección por id; máximo 4 actualizaciones/s; ≥ 5 rondas a la vez = un lote (una transición, sin pulsos ni cascada). La barra de la ronda nueva late (sube y se asienta), los números cuentan y su celda destella en tinta, los chips entran con un pop. Sin efectos de pantalla completa. Con movimiento reducido: cambios directos con fundido breve.
- **Docente:** menú con teclado (flechas, Esc); reinicio con la sesión de Google del docente (paso «Iniciar sesión con Google» si no hay sesión; «Cerrar sesión» en el menú) y confirmación con el número de rondas; F alterna pantalla completa y allí el cursor se oculta tras 3 s quieto.

### Paneles laterales
Panel al 70 % con borde línea, radio panel, relleno gutter y título en label marfil apagado. El contenido son filas separadas por líneas de 1 px, nunca cajas anidadas.
- **Parámetros:** definición a la izquierda en note y valor mono a la derecha.
- **Comparador:** porcentaje en value, decimal en note y error en label. La fila activa lleva la etiqueta «En uso» y texto marfil. La inactiva baja a marfil apagado sin cambiar de peso ni de alto.

## Do's and Don'ts

### Do:
- **Do** usar los tokens por rol (`--color-surface`, `--color-ink`, `--color-chart-*`, `--color-signal-*`) también en Chart.js: los colores se leen de las variables CSS en tiempo de ejecución.
- **Do** acompañar cada estado de ícono y texto; el color es la tercera señal, no la única.
- **Do** mantener objetivos táctiles de 44 px y foco visible (anillo marfil de 2 px).
- **Do** animar solo transform y opacity, y solo al cambiar un estado. Con `prefers-reduced-motion` no hay desplazamientos, solo un cambio de borde de unos 300 ms.
- **Do** reservar altura para cualquier texto que cambie de longitud junto a la gráfica.

### Don't:
- **Don't** usar dashboards SaaS genéricos, degradados índigo o morados, glassmorphism, neón gamer, tarjetas anidadas ni íconos redondos sobre cada título.
- **Don't** usar negro puro ni blanco puro: la tinta y el marfil son el rango completo.
- **Don't** usar verde, ámbar o rojo fuera del semáforo y las condiciones n·p, el resultado de cada tirada y el veredicto de ronda (en «/lanzar» y en los chips de «/en-vivo»).
- **Don't** introducir otra familia tipográfica que no sea Fira Sans o Fira Code.
- **Don't** poner etiquetas sobre los títulos («eyebrows»), numerar secciones ni añadir sombras.
- **Don't** dejar que un panel, un aviso o la tarjeta de Bartoš empuje, redimensione o tape la gráfica.
