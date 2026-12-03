# Firebase

- **Reglas:** copia `firestore.rules.example` en Consola de Firebase → Firestore → Reglas, sustituye `TU_CORREO@gmail.com` por el correo del docente y publica.
- **El correo del docente NO se sube al repositorio.** Solo vive en las reglas publicadas en la consola. El código del cliente nunca decide quién es docente.
- **Configuración web (`src/config/firebase.ts`):** es pública por diseño y puede estar en el repo. Nunca subas claves de servicio, tokens de CLI ni contraseñas.
- **Clave de API:** en Google Cloud → APIs y servicios → Credenciales, restringe la clave web por referentes HTTP (`cr15t14s.github.io/*` y `localhost`), y limita las APIs a las que usa el proyecto.
- **Authentication:** añade `cr15t14s.github.io` (y `localhost`) en Authentication → Configuración → Dominios autorizados.

## Rondas simuladas (`simulada: true`)

- «Simular 50 rondas (demo)» solo funciona con la sesión del docente. Esos documentos llevan el campo extra `simulada: true`; las rondas reales no lo llevan.
- Las reglas solo permiten crear documentos con `simulada` a la cuenta del docente (`validSimulatedRound()`). La app ignora el campo al leer.
- **Al actualizar `firestore.rules.example` hay que volver a pegar y publicar las reglas en la consola**; el repositorio no las despliega por sí solo.
