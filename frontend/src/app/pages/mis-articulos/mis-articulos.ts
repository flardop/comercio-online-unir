import { Component, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Article } from '../../core/models/article';
import { ArticuloService } from '../../core/services/articulo.service';
import { MensajeriaService } from '../../core/services/mensajeria.service';
import { formatPrice } from '../../core/util/etiquetas';
import { Conversacion, MensajeVista } from '../../shared/conversacion/conversacion';
import { EstadoCarga } from '../../shared/estado-carga/estado-carga';
import { EtiquetaEstado } from '../../shared/etiqueta-estado/etiqueta-estado';

@Component({
  selector: 'app-mis-articulos',
  imports: [RouterLink, EstadoCarga, EtiquetaEstado, Conversacion],
  templateUrl: './mis-articulos.html',
  styleUrl: './mis-articulos.css',
})
export class MisArticulos {
  private readonly articuloService = inject(ArticuloService);
  private readonly mensajeria = inject(MensajeriaService);
  private readonly auth = inject(AuthService);
  private readonly conversacion = viewChild(Conversacion);

  protected readonly articulos = signal<Article[]>([]);
  protected readonly articuloVenta = signal<number | null>(null);
  protected readonly articuloChat = signal<number | null>(null);
  protected readonly compradorChatId = signal<number | null>(null);
  protected readonly mensajes = signal<MensajeVista[]>([]);
  protected readonly cargandoMensajes = signal(false);
  protected readonly enviandoMensaje = signal(false);
  protected readonly errorMensajes = signal<string | null>(null);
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

  protected usuarioId(): number {
    return this.auth.currentUser()?.id ?? 0;
  }

  protected async abrirMensajes(id: number): Promise<void> {
    if (this.enviandoMensaje()) return;
    if (this.articuloChat() === id) {
      this.cerrarMensajes();
      return;
    }
    this.articuloVenta.set(null);
    this.articuloChat.set(id);
    this.compradorChatId.set(null);
    this.mensajes.set([]);
    this.errorMensajes.set(null);
    this.compradores.set([]);
    this.cargandoCompradores.set(true);
    try {
      const compradores = await this.articuloService.listarCompradores(id);
      this.compradores.set(compradores);
      if (compradores.length === 0) {
        this.errorMensajes.set('Nadie te ha escrito sobre este artículo.');
        return;
      }
      this.compradorChatId.set(compradores[0].buyerId);
      await this.cargarHilo(id, compradores[0].buyerId);
    } catch {
      this.errorMensajes.set('No se han podido cargar los mensajes.');
    } finally {
      this.cargandoCompradores.set(false);
    }
  }

  protected async cambiarCompradorChat(evento: Event): Promise<void> {
    const id = this.articuloChat();
    const buyerId = Number((evento.target as HTMLSelectElement).value);
    if (id === null || !Number.isInteger(buyerId) || buyerId <= 0 || this.enviandoMensaje()) return;
    this.compradorChatId.set(buyerId);
    await this.cargarHilo(id, buyerId);
  }

  protected cerrarMensajes(): void {
    if (this.enviandoMensaje()) return;
    this.articuloChat.set(null);
    this.compradorChatId.set(null);
    this.mensajes.set([]);
    this.errorMensajes.set(null);
  }

  protected async enviarMensajeChat(contenido: string): Promise<void> {
    const id = this.articuloChat();
    const buyerId = this.compradorChatId();
    if (id === null || buyerId === null || this.enviandoMensaje()) return;
    this.enviandoMensaje.set(true);
    this.errorMensajes.set(null);
    try {
      const mensaje = await this.mensajeria.enviar(id, contenido, buyerId);
      this.mensajes.update((actuales) => [...actuales, mensaje]);
      this.conversacion()?.confirmarEnvio();
    } catch {
      this.errorMensajes.set('No se pudo enviar el mensaje. Tu texto sigue guardado para reintentarlo.');
    } finally {
      this.enviandoMensaje.set(false);
    }
  }

  private async cargarHilo(id: number, buyerId: number): Promise<void> {
    this.cargandoMensajes.set(true);
    this.errorMensajes.set(null);
    this.mensajes.set([]);
    try {
      this.mensajes.set(await this.mensajeria.listar(id, buyerId));
    } catch {
      this.errorMensajes.set('No se han podido cargar los mensajes.');
    } finally {
      this.cargandoMensajes.set(false);
    }
  }

  protected async seleccionarVenta(id: number): Promise<void> {
    this.cerrarMensajes();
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
