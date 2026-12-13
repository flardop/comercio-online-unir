import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Article } from '../../core/models/article';
import { AuthService } from '../../core/auth/auth.service';
import { FavoritosService } from '../../core/services/favoritos.service';
import { CONDITION_LABELS, DEFAULT_EMOJI, formatPrice } from '../../core/util/etiquetas';

@Component({
  selector: 'app-articulo-card',
  imports: [RouterLink],
  templateUrl: './articulo-card.html',
  styleUrl: './articulo-card.css',
})
export class ArticuloCard {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly favoritos = inject(FavoritosService);

  protected readonly procesandoFavorito = signal(false);
  protected readonly errorFavorito = signal<string | null>(null);
  protected readonly favorito = computed(() =>
    this.favoritos.estaMarcado(this.article().id)
  );
  protected readonly articuloPropio = computed(() =>
    this.auth.currentUser()?.id === this.article().ownerId
  );
  readonly article = input.required<Article>();
  readonly emoji = input(DEFAULT_EMOJI);

  protected readonly fotoFallida = signal(false);
  protected readonly foto = computed(() =>
    this.fotoFallida() ? null : (this.article().images[0]?.url ?? null),
  );
  protected readonly precio = computed(() => formatPrice(this.article().price));
  protected readonly condicion = computed(() => CONDITION_LABELS[this.article().condition]);
  protected readonly ciudad = computed(() => this.article().city ?? 'Ubicación sin indicar');

  protected marcarFotoFallida(): void {
    this.fotoFallida.set(true);
  }

  protected async alternarFavorito(): Promise<void> {
    if (!this.auth.isAuthenticated()) {
      await this.router.navigateByUrl('/login');
      return;
    }

    if (this.procesandoFavorito() || this.articuloPropio()) return;

    this.procesandoFavorito.set(true);
    this.errorFavorito.set(null);

    try {
      await this.favoritos.alternar(this.article().id);
    } catch {
      this.errorFavorito.set('No se pudo actualizar el favorito.');
    } finally {
      this.procesandoFavorito.set(false);
    }
  }}
