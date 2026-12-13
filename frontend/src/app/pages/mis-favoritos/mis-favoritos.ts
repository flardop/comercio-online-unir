import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { Article } from '../../core/models/article';
import { ArticuloService } from '../../core/services/articulo.service';
import { FavoritosService } from '../../core/services/favoritos.service';
import { ArticuloCard } from '../../shared/articulo-card/articulo-card';

@Component({
  selector: 'app-mis-favoritos',
  imports: [RouterLink, ArticuloCard],
  templateUrl: './mis-favoritos.html',
  styleUrl: './mis-favoritos.css',
})
export class MisFavoritos {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly articulosService = inject(ArticuloService);
  private readonly favoritosService = inject(FavoritosService);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  private readonly articulosCargados = signal<Article[]>([]);

  protected readonly articulos = computed(() =>
    this.articulosCargados().filter(articulo =>
      this.favoritosService.estaMarcado(articulo.id)
    )
  );

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);

    try {
      const respuesta = await firstValueFrom(
        this.http.get<{ data: number[] }>('/api/favorites', {
          headers: this.auth.cabecerasAutorizacion(),
        })
      );

      const resultados = await Promise.allSettled(
        respuesta.data.map(id => this.articulosService.obtener(id))
      );

      const articulos: Article[] = [];

      for (const resultado of resultados) {
        if (resultado.status === 'fulfilled') {
          articulos.push(resultado.value);
        }
      }

      this.articulosCargados.set(articulos);
      await this.favoritosService.cargar();

    } catch {
      this.error.set('No se han podido cargar tus favoritos. Inténtalo de nuevo.');
    } finally {
      this.cargando.set(false);
    }
  }
}