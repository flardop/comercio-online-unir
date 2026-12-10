import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Purchase } from '../../core/models/purchase';
import { ArticuloService } from '../../core/services/articulo.service';
import { formatPrice } from '../../core/util/etiquetas';
import { EstadoCarga } from '../../shared/estado-carga/estado-carga';

@Component({
  selector: 'app-mis-compras',
  imports: [RouterLink, EstadoCarga],
  templateUrl: './mis-compras.html',
  styleUrl: './mis-compras.css',
})
export class MisCompras {
  private readonly articuloService = inject(ArticuloService);

  protected readonly compras = signal<Purchase[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      this.compras.set(await this.articuloService.listarCompras());
    } catch {
      this.error.set('No se han podido cargar tus compras. Inténtalo de nuevo.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected precio(compra: Purchase): string {
    return formatPrice(compra.article.price);
  }
}
