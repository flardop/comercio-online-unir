import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Purchase } from '../../core/models/purchase';
import { ArticuloService } from '../../core/services/articulo.service';

@Component({
  selector: 'app-valorar',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './valorar.html',
  styleUrl: './valorar.css',
})
export class Valorar {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly articuloService = inject(ArticuloService);

  /** El :id de la ruta: el artículo que se valora. */
  readonly id = input<string>();

  protected readonly notas = [1, 2, 3, 4, 5];
  protected readonly compra = signal<Purchase | null>(null);
  /** Si la compra no se puede cargar, no se muestra el formulario. */
  protected readonly errorCarga = signal('');
  protected readonly guardando = signal(false);
  protected readonly mensajeError = signal('');

  // 0 significa «sin elegir»: no pasa la regla min(1).
  protected readonly formulario = this.fb.nonNullable.group({
    nota: [0, [Validators.required, Validators.min(1), Validators.max(5)]],
  });

  constructor() {
    // Se ejecuta al entrar y cada vez que cambia el id.
    effect(() => {
      this.cargarCompra(Number(this.id()));
    });
  }

  private async cargarCompra(id: number): Promise<void> {
    this.errorCarga.set('');
    try {
      const compras = await this.articuloService.listarCompras();
      const compra = compras.find((c) => c.article.id === id) ?? null;
      this.compra.set(compra);
      if (compra === null) {
        this.errorCarga.set('No se ha encontrado esa compra.');
      } else if (compra.rating !== null) {
        this.compra.set(null);
        this.errorCarga.set('Ya has valorado esta compra.');
      }
    } catch {
      this.errorCarga.set('No se ha podido cargar la compra.');
    }
  }

  protected async enviar(): Promise<void> {
    this.mensajeError.set('');
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    this.guardando.set(true);
    try {
      await this.articuloService.valorar(Number(this.id()), this.formulario.getRawValue().nota);
      await this.router.navigateByUrl('/mis-compras');
    } catch (error) {
      this.mensajeError.set(this.mensajeDe(error));
    } finally {
      this.guardando.set(false);
    }
  }

  /** Cada respuesta de la API tiene su explicación. */
  private mensajeDe(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return 'No se puede valorar: ya lo has valorado o todavía no está vendido.';
    }
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'Solo puede valorar el comprador de este artículo.';
    }
    return 'No se ha podido enviar la valoración. Inténtalo de nuevo.';
  }
}
