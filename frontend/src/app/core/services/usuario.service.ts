import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PublicProfile, ActualizarPerfilPropio } from '../models/public-profile';
import { AuthService } from "../auth/auth.service";

@Injectable({ providedIn: 'root' })
export class UsuarioService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  /** GET /api/users/{id}: la API responde { user }. */
  async obtener(id: number): Promise<PublicProfile> {
    const respuesta = await firstValueFrom(this.http.get<{ user: PublicProfile }>(`/api/users/${id}`));
    return respuesta.user;
  }

  async actualizarPropio(cambios: ActualizarPerfilPropio): Promise<PublicProfile> {
    const respuesta = await firstValueFrom(this.http.patch<{ user: PublicProfile }>('/api/users/me', cambios, { headers: this.auth.cabecerasAutorizacion() }),);
  return respuesta.user;
  }
}
