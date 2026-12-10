import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { COMPRAS_FALSAS } from '../../core/mocks/datos-prueba';
import { ArticuloService } from '../../core/services/articulo.service';
import { Valorar } from './valorar';

/** Deja que terminen las promesas pendientes y repinta la pantalla. */
async function esperar(harness: RouterTestingHarness): Promise<void> {
  harness.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  harness.detectChanges();
}

describe('Valorar una compra', () => {
  const listarCompras = vi.fn();
  const valorar = vi.fn();

  beforeEach(() => {
    listarCompras.mockReset().mockResolvedValue(COMPRAS_FALSAS);
    valorar.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'mis-compras/:id/valorar', component: Valorar },
            { path: 'mis-compras', component: Valorar },
          ],
          withComponentInputBinding(),
        ),
        { provide: ArticuloService, useValue: { listarCompras, valorar } },
      ],
    });
  });

  async function abrir(url = '/mis-compras/911/valorar') {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, Valorar);
    await esperar(harness);
    return { harness, raiz: harness.routeNativeElement as HTMLElement };
  }

  function elegirNota(raiz: HTMLElement, nota: number): void {
    // Angular guarda [value] en su directiva, no en la etiqueta: se busca por orden (la nota 1 es la primera).
    const opciones = Array.from(raiz.querySelectorAll('input[type="radio"]')) as HTMLInputElement[];
    const opcion = opciones[nota - 1];
    opcion.checked = true;
    opcion.dispatchEvent(new Event('change'));
  }

  function enviar(raiz: HTMLElement): void {
    (Array.from(raiz.querySelectorAll('button')).find((b) => b.textContent?.includes('Enviar valoración')) as HTMLButtonElement).click();
  }

  it('dice qué compra se está valorando', async () => {
    const { raiz } = await abrir();
    expect(raiz.querySelector('h1')?.textContent).toContain('Valorar compra');
    expect(raiz.textContent).toContain('FALSO · Cámara instantánea');
  });

  it('ofrece las notas del 1 al 5', async () => {
    const { raiz } = await abrir();
    const etiquetas = Array.from(raiz.querySelectorAll('form label')).map((l) => l.textContent?.trim());
    expect(etiquetas).toEqual(['1', '2', '3', '4', '5']);
  });

  it('sin elegir nota no envía y pide una', async () => {
    const { harness, raiz } = await abrir();
    enviar(raiz);
    await esperar(harness);
    expect(valorar).not.toHaveBeenCalled();
    expect(raiz.textContent).toContain('Elige una nota de 1 a 5.');
  });

  it('envía la nota elegida y vuelve a Mis compras', async () => {
    const { harness, raiz } = await abrir();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    elegirNota(raiz, 4);
    enviar(raiz);
    await esperar(harness);
    expect(valorar).toHaveBeenCalledWith(911, 4);
    expect(navegar).toHaveBeenCalledWith('/mis-compras');
  });

  it('no muestra el formulario si la compra ya esta valorada', async () => {
    const { raiz } = await abrir('/mis-compras/912/valorar');

    expect(raiz.textContent).toContain('Ya has valorado esta compra.');
    expect(raiz.querySelector('form')).toBeNull();
    expect(valorar).not.toHaveBeenCalled();
  });
  it('si la compra no existe, lo dice y no enseña el formulario', async () => {
    const { raiz } = await abrir('/mis-compras/999/valorar');
    expect(raiz.textContent).toContain('No se ha encontrado esa compra.');
    expect(raiz.querySelector('form')).toBeNull();
  });

  it('si falla la carga de la compra, muestra un error', async () => {
    listarCompras.mockRejectedValue(new Error('caída'));
    const { raiz } = await abrir();
    expect(raiz.textContent).toContain('No se ha podido cargar la compra.');
    expect(raiz.querySelector('form')).toBeNull();
  });

  // La API responde 409 si ya la valoró o el artículo no está vendido.
  it('con un 409 explica que ya está valorada o no está vendida', async () => {
    valorar.mockRejectedValue(new HttpErrorResponse({ status: 409 }));
    const { harness, raiz } = await abrir();
    elegirNota(raiz, 5);
    enviar(raiz);
    await esperar(harness);
    expect(raiz.textContent).toContain('ya lo has valorado o todavía no está vendido');
  });

  // La API responde 403 si quien valora no es el comprador.
  it('con un 403 explica que solo valora el comprador', async () => {
    valorar.mockRejectedValue(new HttpErrorResponse({ status: 403 }));
    const { harness, raiz } = await abrir();
    elegirNota(raiz, 5);
    enviar(raiz);
    await esperar(harness);
    expect(raiz.textContent).toContain('Solo puede valorar el comprador de este artículo.');
  });

  it('con cualquier otro fallo muestra un mensaje general y deja volver a intentarlo', async () => {
    valorar.mockRejectedValue(new Error('caída'));
    const { harness, raiz } = await abrir();
    elegirNota(raiz, 2);
    enviar(raiz);
    await esperar(harness);
    expect(raiz.textContent).toContain('No se ha podido enviar la valoración.');
    const boton = Array.from(raiz.querySelectorAll('button')).find((b) => b.textContent?.includes('Enviar valoración')) as HTMLButtonElement;
    expect(boton.disabled).toBe(false);
  });
});
