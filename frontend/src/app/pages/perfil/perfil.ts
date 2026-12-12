import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Article } from '../../core/models/article';
import { Category } from '../../core/models/category';
import { ActualizarPerfilPropio, PublicProfile } from '../../core/models/public-profile';
import { ArticuloService } from '../../core/services/articulo.service';
import { CategoriaService } from '../../core/services/categoria.service';
import { UsuarioService } from '../../core/services/usuario.service';
import { categoryEmoji, formatRating } from '../../core/util/etiquetas';
import { ArticuloCard } from '../../shared/articulo-card/articulo-card';
import { EstadoCarga } from '../../shared/estado-carga/estado-carga';

interface EstadoPerfil {
  cargando: boolean;
  error: string | null;
  vendedor: PublicProfile | null;
  /** null si no se han podido cargar: el perfil se muestra igualmente. */
  articulos: Article[] | null;
  categorias: Category[];
}

const CARGANDO: EstadoPerfil = { cargando: true, error: null, vendedor: null, articulos: null, categorias: [] };

const NO_ENCONTRADO: EstadoPerfil = { ...CARGANDO, cargando: false, error: 'Perfil no encontrado.' };

function estadoError(error: unknown): EstadoPerfil {
  if (error instanceof HttpErrorResponse && error.status === 404) return NO_ENCONTRADO;
  return { ...CARGANDO, cargando: false, error: 'No se ha podido cargar el perfil. Inténtalo de nuevo.' };
}

@Component({
  selector: 'app-perfil',
  imports: [ArticuloCard, EstadoCarga, ReactiveFormsModule, RouterLink],
  templateUrl: './perfil.html',
  styleUrl: './perfil.css',
})
export class Perfil {
  /** El :id de la ruta (lo rellena el router gracias a withComponentInputBinding). */
  readonly id = input<string>();

  private readonly articulosService = inject(ArticuloService);
  private readonly categoriasService = inject(CategoriaService);
  private readonly usuarios = inject(UsuarioService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly fotoFallida = signal(false);

  protected readonly estado = signal<EstadoPerfil>(CARGANDO);

  // Formulario para editar mi propio perfil. Los límites son los mismos que valida la API.
  protected readonly formulario = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(40), Validators.pattern(/^[a-zA-Z0-9_.-]+$/)]],
    bio: ['', Validators.maxLength(2000)],
    city: ['', Validators.maxLength(100)],
    avatarUrl: ['', [Validators.maxLength(500), Validators.pattern(/^$|^https?:\/\/\S+$/)]],
  });
  protected readonly guardando = signal(false);
  protected readonly mensajeGuardado = signal('');
  protected readonly errorGuardado = signal('');

  /** El formulario solo se ofrece si el perfil que se ve es el de la sesión iniciada. */
  protected readonly esMio = computed(() => {
    const { vendedor } = this.estado();
    return vendedor !== null && this.auth.currentUser()?.id === vendedor.id;
  });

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
    if (!Number.isInteger(id) || id <= 0) {
      this.estado.set(NO_ENCONTRADO);
      return;
    }
    this.estado.set(CARGANDO);
    try {
      const vendedor = await this.usuarios.obtener(id);
      const articulos = await this.buscarArticulos(vendedor.id);
      const categorias = await this.buscarCategorias();
      if (peticion !== this.ultimaPeticion) return;
      this.estado.set({ cargando: false, error: null, vendedor, articulos, categorias });
      this.rellenarFormulario(vendedor);
    } catch (error) {
      if (peticion !== this.ultimaPeticion) return;
      this.estado.set(estadoError(error));
    }
  }

  private rellenarFormulario(vendedor: PublicProfile): void {
    this.formulario.reset({
      username: vendedor.username,
      bio: vendedor.bio ?? '',
      city: vendedor.city ?? '',
      avatarUrl: vendedor.avatarUrl ?? '',
    });
    this.mensajeGuardado.set('');
    this.errorGuardado.set('');
  }

  protected async guardar(): Promise<void> {
    this.mensajeGuardado.set('');
    this.errorGuardado.set('');
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    const valores = this.formulario.getRawValue();
    // Un campo vacío se envía como null para borrar el dato.
    const cambios: ActualizarPerfilPropio = {
      username: valores.username.trim(),
      bio: valores.bio.trim() || null,
      city: valores.city.trim() || null,
      avatarUrl: valores.avatarUrl.trim() || null,
    };
    this.guardando.set(true);
    try {
      const actualizado = await this.usuarios.actualizarPropio(cambios);
      const actual = this.estado();
      if (actual.vendedor) {
        // La API no devuelve las valoraciones al guardar (llegan a 0): se conservan las que ya había.
        const { ratingAverage, ratingCount } = actual.vendedor;
        this.estado.set({ ...actual, vendedor: { ...actual.vendedor, ...actualizado, ratingAverage, ratingCount } });
        this.fotoFallida.set(false);
      }
      this.mensajeGuardado.set('Perfil actualizado.');
    } catch (error) {
      this.errorGuardado.set(
        error instanceof HttpErrorResponse && error.status === 409
          ? 'Ese nombre de usuario ya está en uso.'
          : 'No se ha podido guardar el perfil. Inténtalo de nuevo.',
      );
    } finally {
      this.guardando.set(false);
    }
  }

  /** Dato secundario: si falla, el perfil se muestra igualmente. */
  private async buscarArticulos(ownerId: number): Promise<Article[] | null> {
    try {
      return await this.articulosService.listarPorVendedor(ownerId);
    } catch {
      return null;
    }
  }

  /** Dato secundario: si falla, se usa el emoji genérico. */
  private async buscarCategorias(): Promise<Category[]> {
    try {
      return await this.categoriasService.listar();
    } catch {
      return [];
    }
  }

  protected readonly vista = computed(() => {
    const { vendedor } = this.estado();
    if (vendedor === null) return null;
    return {
      nombre: vendedor.name,
      inicial: vendedor.name.charAt(0).toUpperCase(),
      avatar: this.fotoFallida() ? null : vendedor.avatarUrl,
      ciudad: vendedor.city ?? 'Ubicación sin indicar',
      biografia: vendedor.bio,
      valoracion:
        vendedor.ratingCount > 0
          ? `⭐ ${formatRating(vendedor.ratingAverage)} (${vendedor.ratingCount} ${vendedor.ratingCount === 1 ? 'valoración' : 'valoraciones'})`
          : 'Sin valoraciones todavía',
    };
  });

  protected emojiDe(articulo: Article): string {
    const categoria = this.estado().categorias.find((c) => c.id === articulo.categoryId);
    return categoryEmoji(categoria?.name);
  }

  protected marcarFotoFallida(): void {
    this.fotoFallida.set(true);
  }
}
