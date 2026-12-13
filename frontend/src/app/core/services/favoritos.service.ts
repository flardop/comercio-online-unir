import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';

@Injectable({ providedIn: 'root' })
export class FavoritosService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly apiUrl = '/api/favorites';

  private readonly ids = signal<Set<number>>(new Set<number>());
  private usuarioId: number | null = null;
  private version = 0;

  constructor() {
    effect(() => {
      const id = this.auth.currentUser()?.id ?? null;

      untracked(() => {
        if (id === this.usuarioId) return;

        this.usuarioId = id;
        this.version++;
        this.ids.set(new Set<number>());

        if (id !== null) {
          void this.cargar(this.version);
        }
      });
    });
  }

  estaMarcado(articleId: number): boolean {
    return this.ids().has(articleId);
  }

  async cargar(version = this.version): Promise<void> {
    if (!this.auth.isAuthenticated()) return;

    try {
      const respuesta = await firstValueFrom(
        this.http.get<{ data: number[] }>(this.apiUrl, {
          headers: this.auth.cabecerasAutorizacion()
        })
      );

      if (version === this.version) {
        this.ids.set(new Set(respuesta.data));
      }
    } catch (error) {
      console.error('No se pudieron cargar los favoritos.', error);
    }
  }

  async alternar(articleId: number): Promise<void> {
    if (!this.auth.isAuthenticated()) {
      throw new Error('Debes iniciar sesión.');
    }

    const version = this.version;
    const marcado = this.estaMarcado(articleId);
    const url = `${this.apiUrl}/${articleId}`;
    const headers = this.auth.cabecerasAutorizacion();

    if (marcado) {
      await firstValueFrom(this.http.delete(url, { headers }));
    } else {
      await firstValueFrom(this.http.post(url, {}, { headers }));
    }

    if (version !== this.version) return;

    this.ids.update(actuales => {
      const nuevos = new Set(actuales);

      if (marcado) {
        nuevos.delete(articleId);
      } else {
        nuevos.add(articleId);
      }

      return nuevos;
    });
  }
}