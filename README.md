# De la distribución normal a la binomial

Aplicación web interactiva para aprender la aproximación normal a la binomial con un experimento colectivo: cada estudiante lanza una moneda 20 veces y el docente ve cómo las rondas reales se acercan a la curva teórica.

Publicada en GitHub Pages: <https://cr15t14s.github.io/normal-a-binomial/>

## Pantallas

- `/` — **Simulador**: explora la binomial y su aproximación normal (con corrección por continuidad) y comprueba las condiciones con un semáforo.
- `/lanzar` — **Lanzar moneda**: cada estudiante lanza sus rondas desde su móvil, sin cuenta.
- `/en-vivo` — **En vivo**: panel para proyectar con las rondas del salón en tiempo real. El docente inicia sesión con Google solo para reiniciar o simular rondas.

## Tecnologías

Astro, Tailwind CSS, GSAP, Chart.js, TypeScript y Firebase (Firestore y Authentication).

## Cómo ejecutarlo

```bash
npm install
npm run dev
```

Se abre en <http://localhost:4321/normal-a-binomial/>. Para generar la versión de producción: `npm run build`.

## Firebase

La configuración web de Firebase (`src/config/firebase.ts`) es pública por diseño: identifica el proyecto, no da acceso. La seguridad la imponen las reglas de Firestore y la restricción de la clave por dominio. Las reglas de ejemplo y las instrucciones están en [`firebase/`](firebase/).
