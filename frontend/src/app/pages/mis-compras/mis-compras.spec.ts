import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { COMPRAS_FALSAS } from '../../core/mocks/datos-prueba';
import { ArticuloService } from '../../core/services/articulo.service';
import { MisCompras } from './mis-compras';

/** Deja que terminen las promesas pendientes y repinta la pantalla. */
async function esperar(fixture: { detectChanges(): void }): Promise<void> {
  fixture.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
}

describe('Mis compras', () => {
  const listarCompras = vi.fn();

  beforeEach(() => {
    listarCompras.mockReset().mockResolvedValue(COMPRAS_FALSAS);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ArticuloService, useValue: { listarCompras } }],
    });
  });

  async function abrir(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(MisCompras);
    await esperar(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  it('muestra "Cargando" mientras llegan las compras', async () => {
    listarCompras.mockReturnValue(new Promise(() => {}));
    const raiz = await abrir();
    expect(raiz.textContent).toContain('Cargando');
  });

  it('lista todas las compras con su título y su precio', async () => {
    const raiz = await abrir();
    expect(raiz.querySelectorAll('.misArticulo').length).toBe(3);
    expect(raiz.textContent).toContain('FALSO · Cámara instantánea');
    expect(raiz.textContent).toContain('28,50 €');
  });

  // FALSOS: 911 sin valorar, 912 valorada con un 4, 913 sin valorar
  it('ofrece Valorar solo en las compras que todavía no tienen nota', async () => {
    const raiz = await abrir();
    const enlaces = Array.from(raiz.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(enlaces.filter((h) => h?.endsWith('/valorar'))).toEqual(['/mis-compras/911/valorar', '/mis-compras/913/valorar']);
  });

  it('en las compras ya valoradas muestra la nota', async () => {
    const raiz = await abrir();
    expect(raiz.textContent).toContain('Ya valorado: 4/5');
  });

  it('permite volver a Mis artículos', async () => {
    const raiz = await abrir();
    const enlaces = Array.from(raiz.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(enlaces).toContain('/mis-articulos');
  });

  it('si no tiene compras, lo dice', async () => {
    listarCompras.mockResolvedValue([]);
    const raiz = await abrir();
    expect(raiz.textContent).toContain('Todavía no has comprado nada.');
  });

  it('si falla la carga, muestra un error', async () => {
    listarCompras.mockRejectedValue(new Error('caída'));
    const raiz = await abrir();
    expect(raiz.textContent).toContain('No se han podido cargar tus compras.');
  });
});
