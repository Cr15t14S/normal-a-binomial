/**
 * Configuración WEB de Firebase. Es pública por diseño (identifica el proyecto, no da
 * acceso): la seguridad la imponen las reglas de Firestore y la restricción de la clave
 * de API por dominio. Ver firebase/README.md.
 *
 * Solo debe importarla `src/services/*` (Firestore se inicializa en roundsService.ts), y siempre con import() dinámico para que
 * la página `/` no cargue Firebase.
 */
import { initializeApp, getApp, getApps, type FirebaseApp } from 'firebase/app';

export const ROUNDS_COLLECTION = 'rounds';

export const firebaseConfig = {
  apiKey: "AIzaSyDdJ5HFL4xa06D82Q7z-18JxGG3RsdAEYc",
  authDomain: 'normal-a-binomial.firebaseapp.com',
  projectId: 'normal-a-binomial',
  storageBucket: 'normal-a-binomial.firebasestorage.app',
  messagingSenderId: '1093851845381',
  appId: '1:1093851845381:web:8357cf6c3a682922691d6c',
};

export function getFirebaseApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}
