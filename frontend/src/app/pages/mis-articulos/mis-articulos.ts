import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Article } from '../../core/models/article';
import { ArticuloService } from '../../core/services/articulo.service';
import { formatPrice } from '../../core/util/etiquetas';
import { EstadoCarga } from '../../shared/estado-carga/estado-carga';
import { EtiquetaEstado } from '../../shared/etiqueta-estado/etiqueta-estado';

@Component({
  selector: 'app-mis-articulos',
  imports: [RouterLink, EstadoCarga, EtiquetaEstado],
  templateUrl: './mis-articulos.html',
  styleUrl: './mis-articulos.css',
})
export class MisArticulos {
  private readonly articuloService = inject(ArticuloService);

  protected readonly articulos = signal<Article[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      this.articulos.set(await this.articuloService.listarMios());
    } catch {
      this.error.set('No se han podido cargar tus artículos. Inténtalo de nuevo.');
    } finally {
      this.cargando.set(false);
    }
  }

  /** La API responde 409 si se edita un artículo que no está en borrador ni publicado. */
  protected sePuedeEditar(articulo: Article): boolean {
    return articulo.status === 'draft' || articulo.status === 'published';
  }

  protected precio(articulo: Article): string {
    return formatPrice(articulo.price);
  }
}
