import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { Aviso } from '../models/notification';

@Injectable({ providedIn: 'root' })
export class NotificacionService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  async listar(): Promise<Aviso[]> {
    const respuesta = await firstValueFrom(
      this.http.get<{ data: Aviso[] }>('/api/notifications', {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.data;
  }

  async marcarLeidos(): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/notifications/read', {}, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
  }
}
