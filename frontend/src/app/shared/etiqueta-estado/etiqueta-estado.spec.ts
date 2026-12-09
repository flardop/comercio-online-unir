import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ArticleStatus } from '../../core/models/article';
import { STATUS_LABELS } from '../../core/util/etiquetas';
import { EtiquetaEstado } from './etiqueta-estado';

describe('EtiquetaEstado', () => {
  let fixture: ComponentFixture<EtiquetaEstado>;

  beforeEach(() => {
    fixture = TestBed.createComponent(EtiquetaEstado);
  });

  function pintar(estado: ArticleStatus): HTMLElement {
    fixture.componentRef.setInput('estado', estado);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.estado') as HTMLElement;
  }

  it('muestra el texto de cada uno de los cinco estados', () => {
    const estados: ArticleStatus[] = ['draft', 'published', 'in_review', 'removed', 'sold'];
    for (const estado of estados) {
      expect(pintar(estado).textContent?.trim()).toBe(STATUS_LABELS[estado]);
    }
  });

  it('añade una clase distinta por estado para poder darle color', () => {
    expect(pintar('in_review').classList).toContain('estado-in_review');
    expect(pintar('sold').classList).toContain('estado-sold');
  });
});
