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
  protected readonly articuloVenta = signal<number | null>(null);
  protected readonly compradores = signal<{ buyerId: number; buyerName: string }[]>([]);
  protected readonly compradorSeleccionado = signal<number | null>(null);
  protected readonly cargandoCompradores = signal(false);
  protected readonly guardandoVenta = signal(false);
  protected readonly errorVenta = signal<string | null>(null);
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

  protected async seleccionarVenta(id: number): Promise<void> {
    this.articuloVenta.set(id);
    this.compradores.set([]);
    this.compradorSeleccionado.set(null);
    this.errorVenta.set(null);
    this.cargandoCompradores.set(true);

    try {
      this.compradores.set(await this.articuloService.listarCompradores(id));
    } catch {
      this.errorVenta.set('No se han podido cargar los compradores.');
    } finally {
      this.cargandoCompradores.set(false);
    }
  }

  protected cambiarComprador(event: Event): void {
    const valor = (event.target as HTMLSelectElement).value;
    this.compradorSeleccionado.set(valor ? Number(valor) : null);
  }

  protected cancelarVenta(): void {
    if (this.guardandoVenta()) return;
    this.articuloVenta.set(null);
    this.compradorSeleccionado.set(null);
    this.errorVenta.set(null);
  }

  protected async confirmarVenta(): Promise<void> {
    const id = this.articuloVenta();
    const buyerId = this.compradorSeleccionado();

    if (id === null || buyerId === null || this.guardandoVenta()) return;

    const comprador = this.compradores().find((c) => c.buyerId === buyerId);
    if (!comprador) return;

    const articulo = this.articulos().find((a) => a.id === id);
    if (!articulo || articulo.status !== 'published') return;

    const confirmado = window.confirm(
      `¿Confirmas que has vendido "${articulo.title}" a ${comprador.buyerName}?`
    );

    if (!confirmado) return;

    this.guardandoVenta.set(true);
    this.errorVenta.set(null);

    try {
      await this.articuloService.marcarVendido(id, buyerId);
      this.articulos.update((lista) =>
        lista.map((a) => a.id === id ? { ...a, status: 'sold' } : a)
      );
      this.articuloVenta.set(null);
      this.compradores.set([]);
      this.compradorSeleccionado.set(null);
      this.errorVenta.set(null);
    } catch {
      this.errorVenta.set('No se ha podido registrar la venta. Comprueba que el artículo sigue disponible.');
    } finally {
      this.guardandoVenta.set(false);
    }
  }
  protected precio(articulo: Article): string {
    return formatPrice(articulo.price);
  }
}
