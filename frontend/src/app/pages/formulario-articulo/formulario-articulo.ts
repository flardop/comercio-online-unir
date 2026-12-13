import { Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ArticleInput, Condition } from '../../core/models/article';
import { Category } from '../../core/models/category';
import { ArticuloService } from '../../core/services/articulo.service';
import { CategoriaService } from '../../core/services/categoria.service';
import { CONDITION_LABELS } from '../../core/util/etiquetas';

const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES_FOTO = 5 * 1024 * 1024;

@Component({
  selector: 'app-formulario-articulo',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './formulario-articulo.html',
})
export class FormularioArticulo {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly articuloService = inject(ArticuloService);
  private readonly categoriaService = inject(CategoriaService);

  /** El :id de la ruta. Sin id estamos creando; con id, editando. */
  readonly id = input<string>();

  protected readonly categorias = signal<Category[]>([]);
  protected readonly condiciones = Object.entries(CONDITION_LABELS) as [Condition, string][];
  protected readonly guardando = signal(false);
  protected readonly mensajeError = signal('');
  /** Si el artículo a editar no se puede cargar, no se muestra el formulario. */
  protected readonly errorCarga = signal('');

  // La foto: la API guarda una sola imagen (JPG, PNG o WebP, hasta 5 MB).
  protected readonly foto = signal<File | null>(null);
  /** La foto que ya tiene el artículo, al editar. */
  protected readonly fotoActual = signal<string | null>(null);
  protected readonly errorFoto = signal('');
  private readonly fotoRechazada = signal(false);

  protected readonly formulario = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
    description: ['', [Validators.required, Validators.maxLength(5000)]],
    price: [0, [Validators.required, Validators.min(0)]],
    categoryId: [0, [Validators.required, Validators.min(1)]],
    condition: ['' as Condition | '', Validators.required],
    city: ['', Validators.maxLength(100)],
  });

  constructor() {
    this.cargarCategorias();
    // Al entrar en la ruta de editar, se carga el artículo y se rellena el formulario.
    effect(() => {
      const id = this.id();
      if (id !== undefined) {
        this.cargarArticulo(Number(id));
      }
    });
  }

  protected get editando(): boolean {
    return this.id() !== undefined;
  }

  private async cargarCategorias(): Promise<void> {
    try {
      this.categorias.set(await this.categoriaService.listar());
    } catch {
      this.mensajeError.set('No se han podido cargar las categorías.');
    }
  }

  private async cargarArticulo(id: number): Promise<void> {
    try {
      const articulo = await this.articuloService.obtenerMio(id);
      this.formulario.setValue({
        title: articulo.title,
        description: articulo.description,
        price: articulo.price,
        categoryId: articulo.categoryId,
        condition: articulo.condition,
        city: articulo.city ?? '',
      });
      this.fotoActual.set(articulo.images[0]?.url ?? null);
    } catch {
      this.errorCarga.set('No se ha podido cargar el artículo.');
    }
  }

  /** Se llama al elegir un archivo en el campo de la foto. */
  protected elegirFoto(evento: Event): void {
    const archivo = (evento.target as HTMLInputElement).files?.[0] ?? null;
    this.errorFoto.set('');
    this.fotoRechazada.set(false);
    this.foto.set(null);
    if (archivo === null) {
      return;
    }
    if (!TIPOS_FOTO.includes(archivo.type) || archivo.size > MAX_BYTES_FOTO) {
      this.fotoRechazada.set(true);
      this.errorFoto.set('La foto debe ser JPG, PNG o WebP y pesar menos de 5 MB.');
      return;
    }
    this.foto.set(archivo);
  }

  protected async guardar(status: ArticleInput['status']): Promise<void> {
    this.mensajeError.set('');
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    if (this.fotoRechazada()) {
      return;
    }
    // La API responde 400 si se publica un artículo sin imagen.
    this.errorFoto.set('');
    if (status === 'published' && this.foto() === null && this.fotoActual() === null) {
      this.errorFoto.set('Para publicar necesitas una foto.');
      return;
    }

    const valores = this.formulario.getRawValue();
    const datos: ArticleInput = {
      ...valores,
      // El <select> entrega la categoría como texto; la API espera un número.
      categoryId: Number(valores.categoryId),
      condition: valores.condition as Condition,
      status,
    };

    this.guardando.set(true);
    try {
      if (this.editando) {
        await this.articuloService.editar(Number(this.id()), datos, this.foto());
      } else {
        await this.articuloService.crear(datos, this.foto());
      }
      await this.router.navigateByUrl('/mis-articulos');
    } catch {
      this.mensajeError.set('No se ha podido guardar el artículo. Inténtalo de nuevo.');
    } finally {
      this.guardando.set(false);
    }
  }
}
