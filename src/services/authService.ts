/**
 * Sesión del docente (Google). Solo sirve para que Firestore reconozca la cuenta:
 * la autorización real la imponen las reglas de Firestore; aquí NO se comprueba ningún correo.
 * Firebase Auth se importa de forma diferida.
 */
import type { User } from 'firebase/auth';

export class SignInError extends Error {
  readonly code: 'popup-blocked' | 'cancelled' | 'network' | 'unknown';
  constructor(code: SignInError['code'], message: string) {
    super(message);
    this.name = 'SignInError';
    this.code = code;
  }
}

async function loadAuth() {
  const [{ getFirebaseApp }, authMod] = await Promise.all([
    import('../config/firebase'),
    import('firebase/auth'),
  ]);
  return { auth: authMod.getAuth(getFirebaseApp()), authMod };
}

export async function signInTeacher(): Promise<User> {
  const { auth, authMod } = await loadAuth();
  try {
    const provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await authMod.signInWithPopup(auth, provider);
    return result.user;
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    if (code === 'auth/popup-blocked') {
      throw new SignInError('popup-blocked', 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes para este sitio e inténtalo de nuevo.');
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new SignInError('cancelled', 'Se cerró la ventana de Google antes de terminar. Inténtalo de nuevo.');
    }
    if (code === 'auth/network-request-failed') {
      throw new SignInError('network', 'No hay conexión con Google. Revisa la red e inténtalo de nuevo.');
    }
    throw new SignInError('unknown', 'No se pudo iniciar sesión con Google. Inténtalo de nuevo.');
  }
}

export async function signOutTeacher(): Promise<void> {
  const { auth, authMod } = await loadAuth();
  await authMod.signOut(auth);
}

let currentEmail: string | null = null;

/** Correo de la sesión actual (null si no hay). Se actualiza con onTeacherAuthChange. */
export function getTeacherEmail(): string | null {
  return currentEmail;
}

/** Avisa de cada cambio de sesión (incluida la restauración inicial). Devuelve la función de baja. */
export function onTeacherAuthChange(callback: (user: User | null) => void): () => void {
  let cancelled = false;
  let unsubscribe: (() => void) | null = null;
  void loadAuth()
    .then(({ auth, authMod }) => {
      if (cancelled) return;
      unsubscribe = authMod.onAuthStateChanged(auth, (user) => {
        currentEmail = user?.email ?? null;
        callback(user);
      });
    })
    .catch(() => {
      if (!cancelled) callback(null);
    });
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}
