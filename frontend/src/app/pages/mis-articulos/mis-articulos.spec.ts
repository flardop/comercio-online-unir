import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { MIS_ARTICULOS_FALSOS } from '../../core/mocks/datos-prueba';
import { ArticuloService } from '../../core/services/articulo.service';
import { MensajeriaService } from '../../core/services/mensajeria.service';
import { MisArticulos } from './mis-articulos';

/** Deja que terminen las promesas pendientes y repinta la pantalla. */
async function esperar(fixture: { detectChanges(): void }): Promise<void> {
  fixture.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
}

describe('Mis artículos', () => {
  const listarMios = vi.fn();
  const listarCompradores = vi.fn();
  const marcarVendido = vi.fn();
  const listarMensajes = vi.fn();
  const enviarMensaje = vi.fn();

  beforeEach(() => {
    listarMios.mockReset().mockResolvedValue(MIS_ARTICULOS_FALSOS);
    listarCompradores.mockReset().mockResolvedValue([
      { buyerId: 7, buyerName: 'Ana García' },
    ]);
    marcarVendido.mockReset().mockResolvedValue(undefined);
    listarMensajes.mockReset().mockResolvedValue([]);
    enviarMensaje.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ArticuloService, useValue: { listarMios, listarCompradores, marcarVendido } },
        { provide: MensajeriaService, useValue: { listar: listarMensajes, enviar: enviarMensaje } },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 6, email: 'lucia@correo.com', username: 'lucia', name: 'Lucía', role: 'user' as const }),
          },
        },
      ],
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

  it('abre el chat de un comprador y envía la respuesta', async () => {
    listarMensajes.mockResolvedValue([
      { id: 1, remitenteId: 7, contenido: '¿Sigue disponible?', creadoEn: '2026-12-10T10:00:00.000Z' },
    ]);
    enviarMensaje.mockResolvedValue({
      id: 2, remitenteId: 6, contenido: 'Sí, está disponible', creadoEn: '2026-12-10T10:01:00.000Z',
    });
    const fixture = TestBed.createComponent(MisArticulos);
    await esperar(fixture);
    const raiz = fixture.nativeElement as HTMLElement;
    const boton = Array.from(raiz.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Mensajes');
    boton!.click();
    await esperar(fixture);

    expect(listarCompradores).toHaveBeenCalledWith(902);
    expect(listarMensajes).toHaveBeenCalledWith(902, 7);
    expect(raiz.textContent).toContain('¿Sigue disponible?');

    const campo = raiz.querySelector('textarea') as HTMLTextAreaElement;
    campo.value = 'Sí, está disponible';
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (raiz.querySelector('app-conversacion form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await esperar(fixture);

    expect(enviarMensaje).toHaveBeenCalledWith(902, 'Sí, está disponible', 7);
    expect(raiz.textContent).toContain('Sí, está disponible');
  });

  it('muestra compradores interesados al pulsar Marcar como vendido', async () => {
    const fixture = TestBed.createComponent(MisArticulos);
    await esperar(fixture);

    const raiz = fixture.nativeElement as HTMLElement;
    const boton = Array.from(raiz.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Marcar como vendido'));

    expect(boton).toBeDefined();
    boton!.click();

    await esperar(fixture);

    expect(listarCompradores).toHaveBeenCalledWith(902);
    expect(raiz.querySelector('.formularioVenta')).not.toBeNull();
    expect(raiz.textContent).toContain('Ana García');
  });

  it('confirma una venta y actualiza el estado del artículo', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);

    try {
      const fixture = TestBed.createComponent(MisArticulos);
      await esperar(fixture);

      const raiz = fixture.nativeElement as HTMLElement;
      const boton = Array.from(raiz.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Marcar como vendido'));

      boton!.click();
      await esperar(fixture);

      const selector = raiz.querySelector('.formularioVenta select') as HTMLSelectElement;
      expect(selector).not.toBeNull();

      selector.value = '7';
      selector.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      const confirmarBoton = Array.from(raiz.querySelectorAll('.formularioVenta button'))
        .find((b) => b.textContent?.includes('Confirmar venta')) as HTMLButtonElement;

      confirmarBoton.click();
      await esperar(fixture);

      expect(confirmar).toHaveBeenCalledOnce();
      expect(marcarVendido).toHaveBeenCalledWith(902, 7);
      expect(raiz.querySelector('.formularioVenta')).toBeNull();

      const filas = Array.from(raiz.querySelectorAll('.misArticulo'));
      const filaVendida = filas.find((f) => f.textContent?.includes('902') ||
        f.textContent?.includes(MIS_ARTICULOS_FALSOS[1].title));

      expect(filaVendida?.textContent).toContain('Vendido');
    } finally {
      confirmar.mockRestore();
    }
  });

  it('no registra la venta si se cancela la confirmación', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);

    try {
      const fixture = TestBed.createComponent(MisArticulos);
      await esperar(fixture);

      const raiz = fixture.nativeElement as HTMLElement;
      const boton = Array.from(raiz.querySelectorAll('button'))
        .find((b) => b.textContent?.includes('Marcar como vendido'));

      boton!.click();
      await esperar(fixture);

      const selector = raiz.querySelector('.formularioVenta select') as HTMLSelectElement;
      selector.value = '7';
      selector.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      const confirmarBoton = Array.from(raiz.querySelectorAll('.formularioVenta button'))
        .find((b) => b.textContent?.includes('Confirmar venta')) as HTMLButtonElement;

      confirmarBoton.click();
      await esperar(fixture);

      expect(marcarVendido).not.toHaveBeenCalled();
      expect(raiz.querySelector('.formularioVenta')).not.toBeNull();
    } finally {
      confirmar.mockRestore();
    }
  });
});
