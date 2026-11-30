import { AuthUser } from './auth.models';

/** Portada de cada rol. El usuario ve sus artículos, el moderador los reportes y el administrador la gestión. */
export function rutaPorRol(rol: AuthUser['role']): string {
  switch (rol) {
    case 'moderator':
      return '/moderacion';
    case 'admin':
      return '/administracion';
    case 'user':
      return '/mis-articulos';
  }
}
