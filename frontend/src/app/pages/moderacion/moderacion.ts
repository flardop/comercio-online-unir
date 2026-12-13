import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecisionModeracion, ReportePendiente } from '../../core/models/moderation';
import { ModeracionService } from '../../core/services/moderacion.service';
import { CONDITION_LABELS, STATUS_LABELS } from '../../core/util/etiquetas';
import { Condition, ArticleStatus } from '../../core/models/article';
import { EstadoCarga } from '../../shared/estado-carga/estado-carga';

@Component({
  selector: 'app-moderacion',
  imports: [RouterLink, EstadoCarga],
  templateUrl: './moderacion.html',
  styleUrl: './moderacion.css',
})
export class Moderacion {
  private readonly moderacion = inject(ModeracionService);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly pendientes = signal<ReportePendiente[]>([]);
  protected readonly historial = signal<DecisionModeracion[]>([]);
  protected readonly detalle = signal<ReportePendiente | null>(null);
  protected readonly cargandoDetalle = signal(false);
  protected readonly errorDetalle = signal<string | null>(null);
  protected readonly guardando = signal(false);
  protected readonly aviso = signal<string | null>(null);

  constructor() {
    void this.cargar();
  }

  protected async abrir(id: number): Promise<void> {
    this.cargandoDetalle.set(true);
    this.errorDetalle.set(null);
    try {
      this.detalle.set(await this.moderacion.detalle(id));
    } catch (error) {
      this.detalle.set(null);
      this.errorDetalle.set(mensaje(error, 'No se ha podido abrir el reporte.'));
    } finally {
      this.cargandoDetalle.set(false);
    }
  }

  protected condicion(valor: string): string {
    return valor in CONDITION_LABELS ? CONDITION_LABELS[valor as Condition] : valor;
  }

  protected estado(valor: string): string {
    return valor in STATUS_LABELS ? STATUS_LABELS[valor as ArticleStatus] : valor;
  }

  protected accion(valor: DecisionModeracion['action']): string {
    return valor === 'retirar' ? 'Retiró el artículo' : 'Mantuvo el artículo';
  }

  protected fecha(valor: string): string {
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return valor;
    return new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(fecha);
  }

  protected precio(valor: number): string {
    return new Intl.NumberFormat('es', { style: 'currency', currency: 'EUR' }).format(valor);
  }

  protected async resolver(id: number, action: 'mantener' | 'retirar'): Promise<void> {
    this.guardando.set(true);
    this.aviso.set(null);
    try {
      await this.moderacion.resolver(id, action);
      this.detalle.set(null);
      await this.cargar();
    } catch (error) {
      this.aviso.set(mensaje(error, 'No se ha podido guardar la decisión.'));
    } finally {
      this.guardando.set(false);
    }
  }

  private async cargar(): Promise<void> {
    if (this.pendientes().length === 0) this.cargando.set(true);
    this.error.set(null);
    try {
      const [pendientes, historial] = await Promise.all([
        this.moderacion.pendientes(),
        this.moderacion.historial(),
      ]);
      this.pendientes.set(pendientes);
      this.historial.set(historial);
    } catch (error) {
      this.error.set(mensaje(error, 'No se han podido cargar los reportes.'));
    } finally {
      this.cargando.set(false);
    }
  }
}

function mensaje(error: unknown, respaldo: string): string {
  if (error instanceof HttpErrorResponse && error.status === 403) {
    return 'No puedes revisar los reportes.';
  }
  return respaldo;
}
