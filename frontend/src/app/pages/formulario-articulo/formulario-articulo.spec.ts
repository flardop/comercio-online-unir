import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { CATEGORIES, MIS_ARTICULOS_FALSOS } from '../../core/mocks/datos-prueba';
import { ArticuloService } from '../../core/services/articulo.service';
import { CategoriaService } from '../../core/services/categoria.service';
import { FormularioArticulo } from './formulario-articulo';

const FALSO = MIS_ARTICULOS_FALSOS[0];

/** Deja que terminen las promesas pendientes y repinta la pantalla. */
async function esperar(harness: RouterTestingHarness): Promise<void> {
  harness.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  harness.detectChanges();
}

describe('Formulario de artículo', () => {
  const crear = vi.fn();
  const editar = vi.fn();
  const obtenerMio = vi.fn();

  beforeEach(() => {
    crear.mockReset().mockResolvedValue(undefined);
    editar.mockReset().mockResolvedValue(undefined);
    obtenerMio.mockReset().mockResolvedValue(FALSO);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'mis-articulos/nuevo', component: FormularioArticulo },
            { path: 'mis-articulos/:id/editar', component: FormularioArticulo },
            { path: 'mis-articulos', component: FormularioArticulo },
          ],
          withComponentInputBinding(),
        ),
        { provide: ArticuloService, useValue: { crear, editar, obtenerMio } },
        { provide: CategoriaService, useValue: { listar: vi.fn().mockResolvedValue(CATEGORIES) } },
      ],
    });
  });

  async function abrir(url: string) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, FormularioArticulo);
    await esperar(harness);
    return { harness, raiz: harness.routeNativeElement as HTMLElement };
  }

  function escribir(raiz: HTMLElement, nombre: string, valor: string): void {
    const campo = raiz.querySelector(`[formControlName="${nombre}"]`) as HTMLInputElement;
    campo.value = valor;
    campo.dispatchEvent(new Event(campo.tagName === 'SELECT' ? 'change' : 'input'));
  }

  function rellenarValido(raiz: HTMLElement): void {
    escribir(raiz, 'title', 'FALSO · Mesa');
    escribir(raiz, 'description', 'Dato falso.');
    escribir(raiz, 'price', '40');
    escribir(raiz, 'categoryId', '1');
    escribir(raiz, 'condition', 'good');
    escribir(raiz, 'city', 'Valencia');
  }

  /** Simula elegir un archivo en el campo de la foto. */
  function elegirFoto(raiz: HTMLElement, archivo: File): void {
    const campo = raiz.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(campo, 'files', { value: [archivo], configurable: true });
    campo.dispatchEvent(new Event('change'));
  }

  const FOTO = new File(['x'], 'foto.png', { type: 'image/png' });

  function boton(raiz: HTMLElement, texto: string): HTMLButtonElement {
    const botones = Array.from(raiz.querySelectorAll('button'));
    return botones.find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;
  }

  it('al crear, ofrece las categorías y los estados de conservación', async () => {
    const { raiz } = await abrir('/mis-articulos/nuevo');
    expect(obtenerMio).not.toHaveBeenCalled();
    expect(raiz.querySelector('h1')?.textContent).toContain('Nuevo artículo');
    // +1 por la opción vacía "Elige…"
    expect(raiz.querySelectorAll('[formControlName="categoryId"] option').length).toBe(CATEGORIES.length + 1);
    expect(raiz.querySelectorAll('[formControlName="condition"] option').length).toBe(6);
  });

  it('la etiqueta del estado se llama "Estado de conservación" para no confundirla con Borrador o Publicado', async () => {
    const { raiz } = await abrir('/mis-articulos/nuevo');
    const etiquetas = Array.from(raiz.querySelectorAll('label.field > span')).map((e) => e.textContent?.trim());
    expect(etiquetas).toContain('Estado de conservación');
    expect(etiquetas).not.toContain('Estado del artículo');
  });

  it('con datos incorrectos no envía y muestra los errores', async () => {
    const { harness, raiz } = await abrir('/mis-articulos/nuevo');
    escribir(raiz, 'title', 'ab');
    boton(raiz, 'Publicar').click();
    await esperar(harness);
    expect(crear).not.toHaveBeenCalled();
    expect(raiz.querySelectorAll('.fieldError').length).toBeGreaterThan(0);
    expect(raiz.textContent).toContain('El título debe tener entre 3 y 120 caracteres.');
  });

  it('"Publicar" envía el artículo con su foto y estado published, y vuelve a Mis artículos', async () => {
    const { harness, raiz } = await abrir('/mis-articulos/nuevo');
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    rellenarValido(raiz);
    elegirFoto(raiz, FOTO);
    boton(raiz, 'Publicar').click();
    await esperar(harness);
    expect(crear).toHaveBeenCalledWith(
      {
        title: 'FALSO · Mesa', description: 'Dato falso.', price: 40, categoryId: 1,
        condition: 'good', city: 'Valencia', status: 'published',
      },
      FOTO,
    );
    expect(navegar).toHaveBeenCalledWith('/mis-articulos');
  });

  it('"Guardar borrador" envía el artículo con estado draft aunque no tenga foto', async () => {
    const { harness, raiz } = await abrir('/mis-articulos/nuevo');
    rellenarValido(raiz);
    boton(raiz, 'Guardar borrador').click();
    await esperar(harness);
    expect(crear.mock.calls[0][0].status).toBe('draft');
    expect(crear.mock.calls[0][1]).toBeNull();
  });

  // La API responde 400 si se publica sin imagen.
  it('"Publicar" sin foto no envía y pide una foto', async () => {
    const { harness, raiz } = await abrir('/mis-articulos/nuevo');
    rellenarValido(raiz);
    boton(raiz, 'Publicar').click();
    await esperar(harness);
    expect(crear).not.toHaveBeenCalled();
    expect(raiz.textContent).toContain('Para publicar necesitas una foto.');
  });

  it('rechaza una foto que no es JPG, PNG o WebP', async () => {
    const { harness, raiz } = await abrir('/mis-articulos/nuevo');
    rellenarValido(raiz);
    elegirFoto(raiz, new File(['x'], 'doc.pdf', { type: 'application/pdf' }));
    boton(raiz, 'Guardar borrador').click();
    await esperar(harness);
    expect(raiz.textContent).toContain('La foto debe ser JPG, PNG o WebP y pesar menos de 5 MB.');
    expect(crear).not.toHaveBeenCalled();
  });

  it('rechaza una foto de más de 5 MB', async () => {
    const { harness, raiz } = await abrir('/mis-articulos/nuevo');
    rellenarValido(raiz);
    const grande = new File(['x'], 'grande.png', { type: 'image/png' });
    Object.defineProperty(grande, 'size', { value: 5 * 1024 * 1024 + 1 });
    elegirFoto(raiz, grande);
    boton(raiz, 'Guardar borrador').click();
    await esperar(harness);
    expect(raiz.textContent).toContain('La foto debe ser JPG, PNG o WebP y pesar menos de 5 MB.');
    expect(crear).not.toHaveBeenCalled();
  });

  it('al editar, carga el artículo y rellena el formulario', async () => {
    const { raiz } = await abrir('/mis-articulos/901/editar');
    expect(obtenerMio).toHaveBeenCalledWith(901);
    expect(raiz.querySelector('h1')?.textContent).toContain('Editar artículo');
    expect((raiz.querySelector('[formControlName="title"]') as HTMLInputElement).value).toBe(FALSO.title);
    expect((raiz.querySelector('[formControlName="price"]') as HTMLInputElement).value).toBe('60');
  });

  const CON_FOTO = { ...FALSO, images: [{ id: 1, url: 'http://localhost:3000/articles-images/a.jpg', sortOrder: 0 }] };

  it('al editar un artículo que ya tiene foto, la muestra y puede publicarse sin elegir otra', async () => {
    obtenerMio.mockResolvedValue(CON_FOTO);
    const { harness, raiz } = await abrir('/mis-articulos/901/editar');
    expect(raiz.querySelector('img.fotoActual')?.getAttribute('src')).toBe(CON_FOTO.images[0].url);
    boton(raiz, 'Publicar').click();
    await esperar(harness);
    expect(editar).toHaveBeenCalledTimes(1);
    expect(editar.mock.calls[0][0]).toBe(901);
    expect(editar.mock.calls[0][2]).toBeNull();
    expect(crear).not.toHaveBeenCalled();
  });

  it('al editar, si elige otra foto, la envía', async () => {
    obtenerMio.mockResolvedValue(CON_FOTO);
    const { harness, raiz } = await abrir('/mis-articulos/901/editar');
    elegirFoto(raiz, FOTO);
    boton(raiz, 'Guardar borrador').click();
    await esperar(harness);
    expect(editar.mock.calls[0][2]).toBe(FOTO);
  });

  it('al editar un borrador sin foto, "Publicar" pide una foto pero "Guardar borrador" funciona', async () => {
    const { harness, raiz } = await abrir('/mis-articulos/901/editar');
    boton(raiz, 'Publicar').click();
    await esperar(harness);
    expect(editar).not.toHaveBeenCalled();
    expect(raiz.textContent).toContain('Para publicar necesitas una foto.');
    boton(raiz, 'Guardar borrador').click();
    await esperar(harness);
    expect(editar).toHaveBeenCalledTimes(1);
  });

  it('si la API rechaza el guardado, muestra un error y no sale de la página', async () => {
    crear.mockRejectedValue(new Error('400'));
    const { harness, raiz } = await abrir('/mis-articulos/nuevo');
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    rellenarValido(raiz);
    elegirFoto(raiz, FOTO);
    boton(raiz, 'Publicar').click();
    await esperar(harness);
    expect(raiz.textContent).toContain('No se ha podido guardar el artículo.');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('si el artículo a editar no se puede cargar, lo dice', async () => {
    obtenerMio.mockRejectedValue(new Error('404'));
    const { raiz } = await abrir('/mis-articulos/999/editar');
    expect(raiz.textContent).toContain('No se ha podido cargar el artículo.');
    // Sin artículo no hay nada que editar: el formulario y sus botones no se muestran.
    expect(raiz.querySelector('form')).toBeNull();
    expect(raiz.textContent).not.toContain('Publicar');
    expect(raiz.querySelector('a[href="/mis-articulos"]')).not.toBeNull();
  });
});
