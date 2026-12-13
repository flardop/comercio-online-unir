import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { CategoriaAdmin, EstadisticasAdmin, RolAdmin, UsuarioAdmin } from '../models/admin';

@Injectable({ providedIn: 'root' })
export class AdministracionService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly apiUrl = '/api/admin';

  async estadisticas(): Promise<EstadisticasAdmin> {
    const respuesta = await firstValueFrom(
      this.http.get<{ stats: EstadisticasAdmin }>(`${this.apiUrl}/stats`, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.stats;
  }

  async usuarios(): Promise<UsuarioAdmin[]> {
    const respuesta = await firstValueFrom(
      this.http.get<{ data: UsuarioAdmin[] }>(`${this.apiUrl}/users`, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.data;
  }

  async cambiarUsuario(id: number, cambios: { status?: UsuarioAdmin['status']; role?: UsuarioAdmin['role'] }): Promise<UsuarioAdmin> {
    const respuesta = await firstValueFrom(
      this.http.patch<{ user: UsuarioAdmin }>(`${this.apiUrl}/users/${id}`, cambios, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.user;
  }

  async roles(): Promise<RolAdmin[]> {
    const respuesta = await firstValueFrom(
      this.http.get<{ data: RolAdmin[] }>(`${this.apiUrl}/roles`, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.data;
  }

  async categorias(): Promise<CategoriaAdmin[]> {
    const respuesta = await firstValueFrom(
      this.http.get<{ data: CategoriaAdmin[] }>(`${this.apiUrl}/categories`, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.data;
  }

  async crearCategoria(name: string): Promise<CategoriaAdmin> {
    const respuesta = await firstValueFrom(
      this.http.post<{ category: CategoriaAdmin }>(`${this.apiUrl}/categories`, { name }, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.category;
  }

  async cambiarCategoria(id: number, cambios: { name?: string; isActive?: boolean },): Promise<CategoriaAdmin> {
    const respuesta = await firstValueFrom(
      this.http.patch<{ category: CategoriaAdmin }>(`${this.apiUrl}/categories/${id}`,
        cambios,
        {headers: this.auth.cabecerasAutorizacion(),},
    ),);
    return respuesta.category;
  }

  async eliminarCategoria(id: number): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(`${this.apiUrl}/categories/${id}`, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
  }
}
