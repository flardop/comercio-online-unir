import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DecisionModeracion, ReportePendiente } from '../../core/models/moderation';
import { ModeracionService } from '../../core/services/moderacion.service';
import { Moderacion } from './moderacion';

const PENDIENTE: ReportePendiente = {
  id: 4,
  articleId: 6,
  title: 'Auriculares inalámbricos',
  description: 'Auriculares con estuche de carga.',
  price: 35,
  city: 'Madrid',
  condition: 'like_new',
  status: 'in_review',
  reason: 'El anuncio no coincide con el producto.',
  reporterName: 'Lucía Fernández',
  createdAt: '2026-12-01T10:00:00.000Z',
};

const DECISION: DecisionModeracion = {
  id: 1,
  articleId: 4,
  title: 'Mochila de senderismo',
  action: 'mantener',
  note: 'El artículo puede seguir publicado.',
  moderatorName: 'Andrés Romero',
  createdAt: '2026-11-20T09:00:00.000Z',
};

async function esperar(harness: RouterTestingHarness): Promise<void> {
  harness.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  harness.detectChanges();
}

describe('Moderacion', () => {
  const pendientes = vi.fn();
  const detalle = vi.fn();
  const historial = vi.fn();
  const resolver = vi.fn();

  beforeEach(() => {
    pendientes.mockReset().mockResolvedValue([PENDIENTE]);
    detalle.mockReset().mockResolvedValue(PENDIENTE);
    historial.mockReset().mockResolvedValue([DECISION]);
    resolver.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'moderacion', component: Moderacion }]),
        { provide: ModeracionService, useValue: { pendientes, detalle, historial, resolver } },
      ],
    });
  });

  async function abrir(): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/moderacion', Moderacion);
    await esperar(harness);
    return harness.routeNativeElement as HTMLElement;
  }

  it('muestra los reportes pendientes y el historial', async () => {
    const raiz = await abrir();
    expect(raiz.textContent).toContain('Auriculares inalámbricos');
    expect(raiz.textContent).toContain('El anuncio no coincide con el producto.');
    expect(raiz.textContent).toContain('Mantuvo el artículo');
    expect(raiz.textContent).toContain('Mochila de senderismo');
    expect(raiz.textContent).toContain('Andrés Romero');
  });

  it('abre el detalle del reporte elegido', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/moderacion', Moderacion);
    await esperar(harness);
    const raiz = harness.routeNativeElement as HTMLElement;

    (raiz.querySelector('.reporteItem') as HTMLButtonElement).click();
    await esperar(harness);

    expect(detalle).toHaveBeenCalledWith(4);
    expect(raiz.textContent).toContain('Auriculares con estuche de carga.');
    expect(raiz.textContent).toContain('En revisión');
    expect(raiz.textContent).toContain('Lo reportó Lucía Fernández');
    expect(raiz.textContent).toContain('Mantener');
    expect(raiz.textContent).toContain('Retirar');
  });

  it('mantiene el artículo y vuelve a cargar la lista', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/moderacion', Moderacion);
    await esperar(harness);
    const raiz = harness.routeNativeElement as HTMLElement;
    (raiz.querySelector('.reporteItem') as HTMLButtonElement).click();
    await esperar(harness);

    const mantener = [...raiz.querySelectorAll('button')].find((boton) => boton.textContent?.trim() === 'Mantener');
    mantener?.click();
    await esperar(harness);

    expect(resolver).toHaveBeenCalledWith(4, 'mantener');
  });

  it('avisa cuando no hay reportes ni decisiones', async () => {
    pendientes.mockResolvedValue([]);
    historial.mockResolvedValue([]);
    const raiz = await abrir();
    expect(raiz.textContent).toContain('No hay reportes pendientes.');
    expect(raiz.textContent).toContain('Todavía no hay decisiones.');
  });
});
