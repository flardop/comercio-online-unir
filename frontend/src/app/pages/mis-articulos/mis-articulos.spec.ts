import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MIS_ARTICULOS_FALSOS } from '../../core/mocks/datos-prueba';
import { ArticuloService } from '../../core/services/articulo.service';
import { MisArticulos } from './mis-articulos';

/** Deja que terminen las promesas pendientes y repinta la pantalla. */
async function esperar(fixture: { detectChanges(): void }): Promise<void> {
  fixture.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
}

describe('Mis artículos', () => {
  const listarMios = vi.fn();

  beforeEach(() => {
    listarMios.mockReset().mockResolvedValue(MIS_ARTICULOS_FALSOS);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ArticuloService, useValue: { listarMios } }],
    });
  });

  async function abrir(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(MisArticulos);
    await esperar(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  it('muestra "Cargando" mientras llegan los artículos', async () => {
    listarMios.mockReturnValue(new Promise(() => {}));
    const raiz = await abrir();
    expect(raiz.textContent).toContain('Cargando');
  });

  it('lista todos los artículos propios, también los que no están publicados', async () => {
    const raiz = await abrir();
    const filas = raiz.querySelectorAll('.misArticulo');
    expect(filas.length).toBe(5);
    expect(raiz.textContent).toContain('FALSO · Bicicleta en borrador');
    expect(raiz.textContent).toContain('18,50 €');
  });

  it('cada artículo lleva la etiqueta de su estado', async () => {
    const raiz = await abrir();
    const etiquetas = Array.from(raiz.querySelectorAll('.estado')).map((e) => e.textContent?.trim());
    expect(etiquetas).toEqual(['Borrador', 'Publicado', 'En revisión', 'Retirado', 'Vendido']);
  });

  it('ofrece crear un artículo nuevo', async () => {
    const raiz = await abrir();
    const enlaces = Array.from(raiz.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(enlaces).toContain('/mis-articulos/nuevo');
  });

  it('ofrece ir a Mis compras', async () => {
    const raiz = await abrir();
    const enlaces = Array.from(raiz.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(enlaces).toContain('/mis-compras');
  });

  // La API responde 409 al editar un artículo que no está en borrador ni publicado.
  it('solo ofrece Editar en los artículos en borrador o publicados', async () => {
    const raiz = await abrir();
    const enlaces = Array.from(raiz.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    const editar = enlaces.filter((h) => h?.endsWith('/editar'));
    // FALSOS: 901 borrador, 902 publicado, 903 en revisión, 904 retirado, 905 vendido
    expect(editar).toEqual(['/mis-articulos/901/editar', '/mis-articulos/902/editar']);
  });

  it('si no tiene artículos, lo dice', async () => {
    listarMios.mockResolvedValue([]);
    const raiz = await abrir();
    expect(raiz.textContent).toContain('Todavía no has creado ningún artículo.');
  });

  it('si la API falla, muestra un error', async () => {
    listarMios.mockRejectedValue(new Error('caída'));
    const raiz = await abrir();
    expect(raiz.textContent).toContain('No se han podido cargar tus artículos.');
  });
});
