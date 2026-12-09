import { Component, computed, input } from '@angular/core';
import { ArticleStatus } from '../../core/models/article';
import { STATUS_LABELS } from '../../core/util/etiquetas';

@Component({
  selector: 'app-etiqueta-estado',
  templateUrl: './etiqueta-estado.html',
  styleUrl: './etiqueta-estado.css',
})
export class EtiquetaEstado {
  readonly estado = input.required<ArticleStatus>();

  protected readonly texto = computed(() => STATUS_LABELS[this.estado()]);
}
