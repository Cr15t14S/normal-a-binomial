# Design System Master — Normal a Binomial

> Fuente de verdad de los valores: `src/styles/global.css`. Este archivo resume las reglas.
> Generado con ui-ux-pro-max (`--design-system`, variance 3 / motion 2 / density 7) y
> corregido a mano: de su salida se conservó el estilo (Minimalism & Swiss, alto contraste,
> foco visible, reduced-motion) y la estructura de paleta oscura tipo "Developer Tool"
> (fondo, panel un escalón más claro, texto atenuado, borde). Se descartaron el patrón
> "Portfolio Grid", la paleta clara institucional y la tipografía Crimson Pro / Atkinson
> (la tipografía está fijada) y el estilo "Dark Mode (OLED)" (negro puro y acentos neón,
> ambos anti-referencias). Ante conflicto, mandan las reglas de impeccable (craft-floor).

## Producto y modo

Simulador educativo de la aproximación Normal a la Binomial. Modo **Operate**: estabilidad,
lectura rápida de números, la gráfica como protagonista. Ver `PRODUCT.md`.

## Tipografía (fija)

- Fira Sans: interfaz y títulos. Fira Code: datos, números y fórmulas (sin ligaduras, cifras tabulares).
- Roles: `title` 28 · `heading` 18 · `body` 16 · `data-lg` 32 · `data` 15 · `note` 14 · `label` 13 · `micro` 12 (suelo absoluto).
- En oscuro: +interlineado en body/notas, +tracking y +1 peso en label/micro.

## Color por rol

| Rol | Oscuro | Uso |
|---|---|---|
| surface | oklch(19.5% .026 220) | fondo de página, con papel milimetrado |
| panel / panel-raised | oklch(23.5% …) / oklch(27.5% …) | paneles / controles y hover |
| line / line-strong | oklch(34% …) / oklch(58% …) | separadores (decorativo) / bordes de control ≥3:1 |
| ink / ink-muted / ink-faint | marfil 95.5% / 80% / 72% | texto (todos ≥4.5:1 en cualquier superficie) |
| chart-binomial / chart-excluded | marfil 90% / gris tinta 56% | barras incluidas / excluidas |
| chart-normal / chart-normal-area | cian oklch(80% .125 208) / al 26% | curva y área Normal |
| signal-ok / warn / fail | oklch(64% .17 138) / (88% .12 85) / (72% .17 10) | **solo** semáforo de condiciones |

## Reglas

- Verde, ámbar y rojo solo en el semáforo; cada estado lleva ícono y texto.
- El cian es la Normal; no es color de marca ni de botones.
- Sin degradados decorativos, blobs, glassmorphism, neón, índigo/morado, tarjetas anidadas,
  íconos redondos sobre títulos, eyebrows sobre títulos, barras laterales en cajas.
- Única textura: cuadrícula de papel de probabilidad (8px / 40px) y un brillo suave (`chart-glow`) detrás de la gráfica.
- Radios: `mark` 2px · `control` 6px · `panel` 10px. Espaciado base 4px: `stack` 12 · `gutter` 16 · `panel` 20 · `section` 32 · `target` 44.
- Movimiento: solo transform/opacity; `ease-out-expo` para llegadas, `ease-standard` para estados,
  salidas más cortas; 100/160/240/400 ms; a 0 con `prefers-reduced-motion`.
- Objetivos táctiles ≥44px, foco visible (2px en `focus`, offset 3px).
