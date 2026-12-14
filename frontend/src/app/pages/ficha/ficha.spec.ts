import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth/auth.service';
import { ReporteService } from '../../core/services/reporte.service';
import { FavoritosService } from '../../core/services/favoritos.service';
import { MensajeriaService } from '../../core/services/mensajeria.service';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ARTICLES, CATEGORIES, USERS } from '../../core/mocks/datos-prueba';
import { Article } from '../../core/models/article';
import { ArticuloService } from '../../core/services/articulo.service';
import { CategoriaService } from '../../core/services/categoria.service';
import { UsuarioService } from '../../core/services/usuario.service';
import { Ficha } from './ficha';

/** Deja que terminen las promesas pendientes y repinta la pantalla. */
async function esperar(harness: RouterTestingHarness): Promise<void> {
  harness.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  harness.detectChanges();
}

describe('Ficha', () => {
  const obtener = vi.fn();
  const obtenerUsuario = vi.fn();
  const crearReporte = vi.fn();
  const listarMensajes = vi.fn();
  const enviarMensaje = vi.fn();
  const listarCompradores = vi.fn();

  const usuarioActual = signal({
    id: 7,
    email: 'usuario@ejemplo.com',
    username: 'usuario',
    name: 'Usuario',
    role: 'user' as const,
  });

  beforeEach(() => {
    obtener.mockReset();
    obtenerUsuario.mockReset();
    crearReporte.mockReset();
    listarMensajes.mockReset();
    enviarMensaje.mockReset();
    listarCompradores.mockReset();
    listarMensajes.mockResolvedValue([]);
    listarCompradores.mockResolvedValue([]);
    usuarioActual.set({
      id: 7,
      email: 'usuario@ejemplo.com',
      username: 'usuario',
      name: 'Usuario',
      role: 'user',
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'articulos/:id', component: Ficha }], withComponentInputBinding()),
        { provide: AuthService, useValue: { currentUser: usuarioActual } },
        {
          provide: FavoritosService,
          useValue: {
            estaMarcado: () => false,
            alternar: vi.fn(),
          },
        },
        { provide: ReporteService, useValue: { crear: crearReporte } },
        { provide: MensajeriaService, useValue: { listar: listarMensajes, enviar: enviarMensaje } },
        { provide: ArticuloService, useValue: { obtener, listarCompradores } },
        { provide: CategoriaService, useValue: { listar: async () => CATEGORIES } },
        { provide: UsuarioService, useValue: { obtener: obtenerUsuario } },
      ],
    });
  });

  async function abrir(url = '/articulos/1'): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, Ficha);
    await esperar(harness);
    return harness.routeNativeElement as HTMLElement;
  }

  it('muestra el artículo con el diseño de v2', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);
    const raiz = await abrir();
    const texto = raiz.textContent ?? '';
    expect(obtener).toHaveBeenCalledWith(1);
    expect(obtenerUsuario).toHaveBeenCalledWith(1);
    expect(texto).toContain('← Volver a explorar');
    expect(texto).toContain('Cámara instantánea');
    expect(texto).toContain('85,00 €');
    expect(texto).toContain('⌖ Madrid · Tecnología');
    expect(texto).toContain('Descripción');
    expect(texto).toContain('Álex');
    expect(texto).toContain('⭐ 4,9 (12 valoraciones)');
    expect(texto).toContain('📍 Ubicación aproximada: Madrid.');
    expect(raiz.querySelector('.bigImg img')?.getAttribute('src')).toBe(ARTICLES[0].images[0].url);
  });

  it('muestra la conservación y el estado como etiquetas', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);
    const raiz = await abrir();
    const etiquetas = Array.from(raiz.querySelectorAll('.tag')).map((t) => t.textContent?.trim());
    expect(etiquetas).toEqual(['Como nuevo', 'Publicado']);
    expect(raiz.querySelector('.tag.green')?.textContent).toContain('Publicado');
  });

  it('activa Contactar, Reportar y Favoritos', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);

    const raiz = await abrir();
    const botones = Array.from(
      raiz.querySelectorAll<HTMLButtonElement>('.detail button')
    );

    expect(botones.length).toBe(3);
    expect(botones[0].textContent).toContain('Contactar');
    expect(botones[0].disabled).toBe(false);
    expect(botones[1].disabled).toBe(false);
    expect(botones[2].textContent).toContain('Reportar');
    expect(botones[2].disabled).toBe(false);
  });

  it('no deja reportar un artículo propio', async () => {
    usuarioActual.update((usuario) => ({ ...usuario, id: ARTICLES[0].ownerId }));
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);

    const raiz = await abrir();

    expect(raiz.querySelector('.detail')?.textContent).not.toContain('Reportar');
  });

  it('abre el chat y recupera mensajes del articulo', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);

    listarMensajes.mockResolvedValue([
      {
        id: 21,
        remitenteId: ARTICLES[0].ownerId,
        contenido: 'Hola, sigue disponible',
        creadoEn: '2026-12-10T10:00:00.000Z',
      },
    ]);

    const raiz = await abrir();

    const boton = Array.from(
      raiz.querySelectorAll<HTMLButtonElement>('.detail button')
    ).find((elemento) => elemento.textContent?.includes('Contactar'));

    expect(boton).toBeDefined();

    boton!.click();
    TestBed.tick();

    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    expect(listarMensajes).toHaveBeenCalledWith(ARTICLES[0].id);
    expect(raiz.querySelector('app-conversacion')).not.toBeNull();
    expect(raiz.textContent).toContain('Hola, sigue disponible');
  });

  it('conserva el mensaje escrito si falla el envio', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);
    enviarMensaje.mockRejectedValue(new Error('Error de red'));

    const raiz = await abrir();

    const boton = Array.from(
      raiz.querySelectorAll<HTMLButtonElement>('.detail button')
    ).find((elemento) => elemento.textContent?.includes('Contactar'));

    boton!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    const campo = raiz.querySelector(
      'app-conversacion textarea'
    ) as HTMLTextAreaElement;

    campo.value = 'Quiero comprar este articulo';
    campo.dispatchEvent(new Event('input'));
    TestBed.tick();

    const formulario = raiz.querySelector(
      'app-conversacion form'
    ) as HTMLFormElement;

    formulario.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    expect(enviarMensaje).toHaveBeenCalledWith(
      ARTICLES[0].id,
      'Quiero comprar este articulo'
    );

    expect(campo.value).toBe('Quiero comprar este articulo');
    expect(raiz.textContent).toContain(
      'No se pudo enviar el mensaje'
    );
  });

  it('el vendedor abre el hilo de quien le ha escrito y puede contestar', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);
    listarCompradores.mockResolvedValue([{ buyerId: 9, buyerName: 'Ana García' }]);
    listarMensajes.mockResolvedValue([
      {
        id: 31,
        remitenteId: 9,
        contenido: 'Sigue disponible',
        creadoEn: '2026-12-10T10:00:00.000Z',
      },
    ]);
    enviarMensaje.mockResolvedValue({
      id: 32,
      remitenteId: ARTICLES[0].ownerId,
      contenido: 'Sí, está disponible',
      creadoEn: '2026-12-10T10:02:00.000Z',
    });

    usuarioActual.set({
      id: ARTICLES[0].ownerId,
      email: 'vendedor@ejemplo.com',
      username: 'vendedor',
      name: 'Vendedor',
      role: 'user',
    });

    const raiz = await abrir();

    const boton = Array.from(
      raiz.querySelectorAll<HTMLButtonElement>('.detail button')
    ).find((elemento) => elemento.textContent?.includes('Mensajes'));

    expect(boton).toBeDefined();
    expect(boton!.disabled).toBe(false);
    boton!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    expect(listarCompradores).toHaveBeenCalledWith(ARTICLES[0].id);
    expect(listarMensajes).toHaveBeenCalledWith(ARTICLES[0].id, 9);
    expect(raiz.textContent).toContain('Ana García');
    expect(raiz.textContent).toContain('Sigue disponible');

    const campo = raiz.querySelector('app-conversacion textarea') as HTMLTextAreaElement;
    campo.value = 'Sí, está disponible';
    campo.dispatchEvent(new Event('input'));
    TestBed.tick();
    (raiz.querySelector('app-conversacion form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    expect(enviarMensaje).toHaveBeenCalledWith(ARTICLES[0].id, 'Sí, está disponible', 9);
  });

  it('avisa al vendedor si nadie le ha escrito', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);
    usuarioActual.set({
      id: ARTICLES[0].ownerId,
      email: 'vendedor@ejemplo.com',
      username: 'vendedor',
      name: 'Vendedor',
      role: 'user',
    });

    const raiz = await abrir();
    const boton = Array.from(
      raiz.querySelectorAll<HTMLButtonElement>('.detail button')
    ).find((elemento) => elemento.textContent?.includes('Mensajes'));
    boton!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    expect(raiz.textContent).toContain('Nadie te ha escrito sobre este artículo.');
    expect(raiz.querySelector('app-conversacion')).toBeNull();
  });
  it('envia un mensaje desde el chat y muestra la respuesta guardada', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);

    enviarMensaje.mockResolvedValue({
      id: 22,
      remitenteId: 7,
      contenido: 'Me interesa el articulo',
      creadoEn: '2026-12-10T10:05:00.000Z',
    });

    const raiz = await abrir();

    const boton = Array.from(
      raiz.querySelectorAll<HTMLButtonElement>('.detail button')
    ).find((elemento) => elemento.textContent?.includes('Contactar'));

    boton!.click();

    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    const campo = raiz.querySelector(
      'app-conversacion textarea'
    ) as HTMLTextAreaElement;

    expect(campo).not.toBeNull();

    campo.value = 'Me interesa el articulo';
    campo.dispatchEvent(new Event('input'));
    TestBed.tick();

    const formulario = raiz.querySelector(
      'app-conversacion form'
    ) as HTMLFormElement;

    formulario.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    expect(enviarMensaje).toHaveBeenCalledWith(
      ARTICLES[0].id,
      'Me interesa el articulo'
    );

    expect(raiz.textContent).toContain('Me interesa el articulo');
    expect(campo.value).toBe('');
  });

  it('abre el formulario y envia un reporte al backend', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);

    crearReporte.mockResolvedValue({
      report: {
        id: 15,
        articleId: ARTICLES[0].id,
        status: 'pendiente',
      },
    });

    const raiz = await abrir();

    const botonReportar = Array.from(
      raiz.querySelectorAll<HTMLButtonElement>('.detail button')
    ).find((boton) => boton.textContent?.trim() === 'Reportar');

    expect(botonReportar).toBeDefined();

    botonReportar!.click();
    TestBed.tick();

    const campo = raiz.querySelector(
      '#motivoReporte'
    ) as HTMLTextAreaElement;

    expect(campo).not.toBeNull();

    campo.value = 'La descripcion es incorrecta';
    campo.dispatchEvent(new Event('input'));
    TestBed.tick();

    const formulario = raiz.querySelector(
      'form.formularioReporte'
    ) as HTMLFormElement;

    formulario.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();

    expect(crearReporte).toHaveBeenCalledWith(
      ARTICLES[0].id,
      'La descripcion es incorrecta'
    );

    expect(raiz.textContent).toContain(
      'Tu reporte se ha enviado correctamente.'
    );
  });

  it('no muestra datos de contacto del vendedor', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);
    const raiz = await abrir();
    expect(raiz.textContent).not.toMatch(/@|teléfono|email/i);
  });

  it('usa el emoji de la categoría si el artículo no tiene fotos', async () => {
    obtener.mockResolvedValue({ ...ARTICLES[0], images: [] });
    obtenerUsuario.mockResolvedValue(USERS[0]);
    const raiz = await abrir();
    expect(raiz.querySelector('.bigImg img')).toBeNull();
    expect(raiz.querySelector('.bigImg .emojiFallback')?.textContent).toBe('📷');
  });

  it('sigue mostrando el artículo si falla la carga del vendedor', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    const raiz = await abrir();
    expect(raiz.textContent).toContain('Cámara instantánea');
    expect(raiz.textContent).toContain('Vendedor no disponible');
  });

  it('muestra «Artículo no encontrado.» si la API responde 404', async () => {
    obtener.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    const raiz = await abrir('/articulos/999');
    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain('Artículo no encontrado.');
    expect(raiz.querySelector('.detail')).toBeNull();
  });

  it('muestra un error genérico si la API falla', async () => {
    obtener.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    const raiz = await abrir();
    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain('No se ha podido cargar el artículo');
  });

  it('muestra el estado cargando mientras llega la respuesta', async () => {
    obtener.mockReturnValue(new Promise(() => {}));
    const raiz = await abrir();
    expect(raiz.textContent).toContain('Cargando');
    expect(raiz.querySelector('.detail')).toBeNull();
  });

  it('no consulta la API y muestra «Artículo no encontrado.» si el id no es un entero positivo', async () => {
    const raiz = await abrir('/articulos/abc');
    expect(obtener).not.toHaveBeenCalled();
    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain('Artículo no encontrado.');
  });

  it('vuelve a mostrar la foto al cambiar de artículo tras fallar la anterior', async () => {
    obtener.mockImplementation(async (id: number) => ARTICLES.find((a) => a.id === id) ?? ARTICLES[0]);
    obtenerUsuario.mockResolvedValue(USERS[0]);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/articulos/1', Ficha);
    await esperar(harness);
    const raiz = harness.routeNativeElement as HTMLElement;
    raiz.querySelector('.bigImg img')?.dispatchEvent(new Event('error'));
    harness.detectChanges();
    expect(raiz.querySelector('.bigImg img')).toBeNull();
    expect(raiz.querySelector('.bigImg .emojiFallback')).not.toBeNull();
    const otro = ARTICLES.find((a) => a.id !== 1 && a.images.length > 0) as (typeof ARTICLES)[number];
    await harness.navigateByUrl(`/articulos/${otro.id}`);
    await esperar(harness);
    expect(raiz.querySelector('.bigImg img')?.getAttribute('src')).toBe(otro.images[0].url);
  });

  it('el bloque del vendedor enlaza a su perfil público', async () => {
    obtener.mockResolvedValue(ARTICLES[2]);
    obtenerUsuario.mockResolvedValue(USERS[2]);
    const raiz = await abrir('/articulos/3');
    const enlace = raiz.querySelector('a.vendedor');
    expect(enlace?.getAttribute('href')).toBe('/perfiles/3');
    expect(enlace?.textContent).toContain('Nerea');
    expect(enlace?.textContent).toContain('Ver perfil');
  });

  it('no enlaza al perfil si no se ha podido cargar el vendedor', async () => {
    obtener.mockResolvedValue(ARTICLES[0]);
    obtenerUsuario.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    const raiz = await abrir();
    expect(raiz.querySelector('a[href^="/perfiles/"]')).toBeNull();
    expect(raiz.querySelector('.vendedor')?.textContent).toContain('Vendedor no disponible');
  });

  it('limpia el formulario de reporte al cambiar de articulo', async () => {
    obtener.mockImplementation(
      async (id: number) => ARTICLES.find((a) => a.id === id) ?? ARTICLES[0]
    );
    obtenerUsuario.mockResolvedValue(USERS[0]);

    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/articulos/1', Ficha);
    await esperar(harness);

    const raiz = harness.routeNativeElement as HTMLElement;

    const boton = Array.from(
      raiz.querySelectorAll<HTMLButtonElement>('.detail button')
    ).find((elemento) => elemento.textContent?.trim() === 'Reportar');

    boton!.click();
    harness.detectChanges();

    expect(raiz.querySelector('#motivoReporte')).not.toBeNull();

    await harness.navigateByUrl('/articulos/3');
    await esperar(harness);

    expect(raiz.querySelector('#motivoReporte')).toBeNull();
    expect(raiz.textContent).not.toContain('Tu reporte se ha enviado correctamente.');
  });
  it('ignora una respuesta que llega tarde de un artículo anterior', async () => {
    let responderTarde: (a: Article) => void = () => {};
    obtener.mockReturnValueOnce(new Promise<Article>((resolve) => (responderTarde = resolve)));
    obtener.mockResolvedValue(ARTICLES[2]);
    obtenerUsuario.mockResolvedValue(USERS[2]);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/articulos/1', Ficha);
    await esperar(harness);
    await harness.navigateByUrl('/articulos/3');
    await esperar(harness);
    responderTarde(ARTICLES[0]);
    await esperar(harness);
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(ARTICLES[2].title);
  });
});
