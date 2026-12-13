import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { FavoritosService } from '../../core/services/favoritos.service';
import { ReporteService } from '../../core/services/reporte.service';
import { MensajeriaService } from '../../core/services/mensajeria.service';
import { Conversacion, MensajeVista } from '../../shared/conversacion/conversacion';
import { Article } from '../../core/models/article';
import { Category } from '../../core/models/category';
import { PublicProfile } from '../../core/models/public-profile';
import { ArticuloService } from '../../core/services/articulo.service';
import { CategoriaService } from '../../core/services/categoria.service';
import { UsuarioService } from '../../core/services/usuario.service';
import { CONDITION_LABELS, STATUS_LABELS, categoryEmoji, formatPrice, formatRating } from '../../core/util/etiquetas';
import { EstadoCarga } from '../../shared/estado-carga/estado-carga';

interface EstadoFicha {
  cargando: boolean;
  error: string | null;
  article: Article | null;
  categoria: Category | null;
  vendedor: PublicProfile | null;
}

const CARGANDO: EstadoFicha = { cargando: true, error: null, article: null, categoria: null, vendedor: null };

const NO_ENCONTRADO: EstadoFicha = { ...CARGANDO, cargando: false, error: 'Artículo no encontrado.' };

function estadoError(error: unknown): EstadoFicha {
  const noEncontrado = error instanceof HttpErrorResponse && error.status === 404;
  return {
    ...CARGANDO,
    cargando: false,
    error: noEncontrado
      ? 'Artículo no encontrado.'
      : 'No se ha podido cargar el artículo. Inténtalo de nuevo.',
  };
}

@Component({
  selector: 'app-ficha',
  imports: [EstadoCarga, RouterLink, Conversacion],
  templateUrl: './ficha.html',
  styleUrl: './ficha.css',
})
export class Ficha {
  /** El :id de la ruta (lo rellena el router gracias a withComponentInputBinding). */
  readonly id = input<string>();

  private readonly auth = inject(AuthService);
  private readonly favoritos = inject(FavoritosService);

  protected readonly procesandoFavorito = signal(false);
  protected readonly errorFavorito = signal<string | null>(null);

  protected readonly favorito = computed(() => {
    const articulo = this.estado().article;
    return articulo !== null && this.favoritos.estaMarcado(articulo.id);
  });

  protected readonly articuloPropio = computed(() => {
    const articulo = this.estado().article;
    const usuario = this.usuarioActual();

    return articulo !== null && usuario !== null &&
      articulo.ownerId === usuario.id;
  });
  private readonly reportes = inject(ReporteService);
  private readonly mensajeria = inject(MensajeriaService);

  private readonly componenteConversacion = viewChild(Conversacion);

  protected readonly chatAbierto = signal(false);
  protected readonly compradoresChat = signal<{ buyerId: number; buyerName: string }[]>([]);
  protected readonly compradorChatId = signal<number | null>(null);
  protected readonly mensajes = signal<MensajeVista[]>([]);
  protected readonly cargandoMensajes = signal(false);
  protected readonly enviandoMensaje = signal(false);
  protected readonly errorMensajes = signal<string | null>(null);
  protected readonly errorChatAcceso = signal<string | null>(null);
  protected readonly usuarioActual = this.auth.currentUser;

  protected readonly reporteAbierto = signal(false);
  protected readonly motivoReporte = signal('');
  protected readonly enviandoReporte = signal(false);
  protected readonly errorReporte = signal<string | null>(null);
  protected readonly exitoReporte = signal(false);

  private readonly articulos = inject(ArticuloService);
  private readonly categorias = inject(CategoriaService);
  private readonly usuarios = inject(UsuarioService);

  protected readonly fotoFallida = signal(false);

  protected readonly estado = signal<EstadoFicha>(CARGANDO);

  /** Número de la última carga: sirve para ignorar las respuestas que llegan tarde. */
  private ultimaPeticion = 0;

  constructor() {
    // El effect se ejecuta al entrar y cada vez que cambia el id.
    effect(() => {
      this.cargar(Number(this.id()));
    });
  }

  private async cargar(id: number): Promise<void> {
    const peticion = ++this.ultimaPeticion;
    this.fotoFallida.set(false);
    this.chatAbierto.set(false);
    this.compradoresChat.set([]);
    this.compradorChatId.set(null);
    this.mensajes.set([]);
    this.errorMensajes.set(null);
    this.errorChatAcceso.set(null);
    this.reporteAbierto.set(false);
    this.motivoReporte.set('');
    this.errorReporte.set(null);
    this.exitoReporte.set(false);
    if (!Number.isInteger(id) || id <= 0) {
      this.estado.set(NO_ENCONTRADO);
      return;
    }
    this.estado.set(CARGANDO);
    try {
      const article = await this.articulos.obtener(id);
      const categoria = await this.buscarCategoria(article.categoryId);
      const vendedor = await this.buscarVendedor(article.ownerId);
      if (peticion !== this.ultimaPeticion) return;
      this.estado.set({ cargando: false, error: null, article, categoria, vendedor });
    } catch (error) {
      if (peticion !== this.ultimaPeticion) return;
      this.estado.set(estadoError(error));
    }
  }

  /** Dato secundario: si falla, la ficha se muestra igualmente. */
  private async buscarCategoria(id: number): Promise<Category | null> {
    try {
      const categorias = await this.categorias.listar();
      return categorias.find((c) => c.id === id) ?? null;
    } catch {
      return null;
    }
  }

  /** Dato secundario: si falla, la ficha se muestra igualmente. */
  private async buscarVendedor(id: number): Promise<PublicProfile | null> {
    try {
      return await this.usuarios.obtener(id);
    } catch {
      return null;
    }
  }

  protected readonly vista = computed(() => {
    const { article, categoria, vendedor } = this.estado();
    if (article === null) return null;
    const nombre = vendedor?.name ?? 'Vendedor';
    return {
      titulo: article.title,
      descripcion: article.description,
      precio: formatPrice(article.price),
      condicion: CONDITION_LABELS[article.condition],
      estado: STATUS_LABELS[article.status],
      ciudad: article.city ?? 'Ubicación sin indicar',
      categoria: categoria?.name ?? 'Sin categoría',
      foto: this.fotoFallida() ? null : (article.images[0]?.url ?? null),
      emoji: categoryEmoji(categoria?.name),
      vendedor: nombre,
      perfilId: vendedor?.id ?? null,
      inicial: nombre.charAt(0).toUpperCase(),
      valoracion:
        vendedor === null
          ? 'Vendedor no disponible'
          : vendedor.ratingCount > 0
            ? `⭐ ${formatRating(vendedor.ratingAverage)} (${vendedor.ratingCount} valoraciones)`
            : 'Sin valoraciones todavía',
    };
  });

  protected esDueno(): boolean {
    const article = this.estado().article;
    const usuario = this.usuarioActual();
    return article !== null && usuario !== null && usuario.id === article.ownerId;
  }

  protected async abrirChat(): Promise<void> {
    this.errorChatAcceso.set(null);

    const article = this.estado().article;
    if (!article) return;

    const usuario = this.usuarioActual();

    if (!usuario) {
      this.errorChatAcceso.set('Inicia sesión para contactar con el vendedor.');
      return;
    }

    if (this.chatAbierto()) {
      if (this.enviandoMensaje()) return;
      this.chatAbierto.set(false);
      return;
    }

    this.chatAbierto.set(true);
    this.cargandoMensajes.set(true);
    this.errorMensajes.set(null);
    this.mensajes.set([]);
    this.compradoresChat.set([]);
    this.compradorChatId.set(null);

    const peticion = this.ultimaPeticion;
    let buyerId: number | undefined;

    try {
      if (usuario.id === article.ownerId) {
        const compradores = await this.articulos.listarCompradores(article.id);
        if (peticion !== this.ultimaPeticion || !this.chatAbierto()) return;
        this.compradoresChat.set(compradores);
        if (compradores.length === 0) {
          this.errorChatAcceso.set('Nadie te ha escrito sobre este artículo.');
          return;
        }
        buyerId = compradores[0].buyerId;
        this.compradorChatId.set(buyerId);
      }

      const mensajes = buyerId === undefined
        ? await this.mensajeria.listar(article.id)
        : await this.mensajeria.listar(article.id, buyerId);

      if (peticion !== this.ultimaPeticion || !this.chatAbierto()) return;

      this.mensajes.set(mensajes);
    } catch {
      if (peticion !== this.ultimaPeticion || !this.chatAbierto()) return;

      this.errorMensajes.set(
        'No se pudieron cargar los mensajes. Puedes intentar enviar uno nuevo.'
      );
    } finally {
      if (peticion === this.ultimaPeticion) {
        this.cargandoMensajes.set(false);
      }
    }
  }

  protected async cambiarComprador(evento: Event): Promise<void> {
    const buyerId = Number((evento.target as HTMLSelectElement).value);
    const article = this.estado().article;
    if (!article || !Number.isInteger(buyerId) || buyerId <= 0 || this.enviandoMensaje()) return;

    this.compradorChatId.set(buyerId);
    this.cargandoMensajes.set(true);
    this.errorMensajes.set(null);
    this.mensajes.set([]);
    const peticion = this.ultimaPeticion;

    try {
      const mensajes = await this.mensajeria.listar(article.id, buyerId);
      if (peticion !== this.ultimaPeticion || !this.chatAbierto()) return;
      this.mensajes.set(mensajes);
    } catch {
      if (peticion !== this.ultimaPeticion || !this.chatAbierto()) return;
      this.errorMensajes.set('No se pudieron cargar los mensajes. Puedes intentar enviar uno nuevo.');
    } finally {
      if (peticion === this.ultimaPeticion) this.cargandoMensajes.set(false);
    }
  }

  protected async enviarMensajeChat(contenido: string): Promise<void> {
    if (this.enviandoMensaje() || !this.chatAbierto()) return;

    const article = this.estado().article;
    const usuario = this.usuarioActual();

    if (!article || !usuario) return;
    const buyerId = usuario.id === article.ownerId ? this.compradorChatId() ?? undefined : undefined;
    if (usuario.id === article.ownerId && buyerId === undefined) return;

    this.enviandoMensaje.set(true);
    this.errorMensajes.set(null);

    const peticion = this.ultimaPeticion;

    try {
      const mensaje = buyerId === undefined
        ? await this.mensajeria.enviar(article.id, contenido)
        : await this.mensajeria.enviar(article.id, contenido, buyerId);

      if (peticion !== this.ultimaPeticion || !this.chatAbierto()) return;

      this.mensajes.update((actuales) => [...actuales, mensaje]);

      // Solo borramos el borrador cuando la API confirma el envio.
      this.componenteConversacion()?.confirmarEnvio();
    } catch {
      if (peticion !== this.ultimaPeticion || !this.chatAbierto()) return;

      this.errorMensajes.set(
        'No se pudo enviar el mensaje. Tu texto sigue guardado para reintentarlo.'
      );
    } finally {
      this.enviandoMensaje.set(false);
    }
  }
  protected abrirReporte(): void {
    this.errorReporte.set(null);
    this.exitoReporte.set(false);

    if (!this.usuarioActual()) {
      this.errorReporte.set('Inicia sesión para reportar este artículo.');
      return;
    }

    this.motivoReporte.set('');
    this.reporteAbierto.set(true);
  }

  protected cerrarReporte(): void {
    if (this.enviandoReporte()) return;

    this.reporteAbierto.set(false);
    this.errorReporte.set(null);
  }

  protected actualizarMotivo(event: Event): void {
    const campo = event.target as HTMLTextAreaElement;
    this.motivoReporte.set(campo.value);
  }

  protected async enviarReporte(event: Event): Promise<void> {
    event.preventDefault();

    if (this.enviandoReporte()) return;

    const article = this.estado().article;
    const motivo = this.motivoReporte().trim();

    if (!article) return;

    if (!motivo || motivo.length > 500) {
      this.errorReporte.set('Escribe un motivo de entre 1 y 500 caracteres.');
      return;
    }

    this.enviandoReporte.set(true);
    this.errorReporte.set(null);

    try {
      await this.reportes.crear(article.id, motivo);

      this.reporteAbierto.set(false);
      this.exitoReporte.set(true);
      this.motivoReporte.set('');
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 401 || error.status === 403) {
          this.errorReporte.set('Tu sesión no permite enviar el reporte. Vuelve a iniciar sesión.');
        } else if (error.error?.error?.code === 'REPORT_ALREADY_OPEN') {
          this.errorReporte.set('Este artículo ya tiene un reporte abierto.');
        } else {
          this.errorReporte.set('No se pudo enviar el reporte. Inténtalo de nuevo.');
        }
      } else {
        this.errorReporte.set('No se pudo enviar el reporte. Inténtalo de nuevo.');
      }
    } finally {
      this.enviandoReporte.set(false);
    }
  }
  protected marcarFotoFallida(): void {
    this.fotoFallida.set(true);
  }

  protected async alternarFavorito(): Promise<void> {
    const articulo = this.estado().article;

    if (!articulo || this.procesandoFavorito() || this.articuloPropio()) {
      return;
    }

    if (!this.auth.isAuthenticated()) {
      this.errorFavorito.set('Inicia sesión para guardar artículos en favoritos.');
      return;
    }

    this.procesandoFavorito.set(true);
    this.errorFavorito.set(null);

    try {
      await this.favoritos.alternar(articulo.id);
    } catch {
      this.errorFavorito.set('No se pudo actualizar el favorito. Inténtalo de nuevo.');
    } finally {
      this.procesandoFavorito.set(false);
    }
  }}
