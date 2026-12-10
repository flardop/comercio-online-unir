import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ARTICLES } from '../mocks/datos-prueba';
import { ArticleInput } from '../models/article';
import { ArticuloService } from './articulo.service';

describe('ArticuloService', () => {
  let service: ArticuloService;
  let http: HttpTestingController;

  const PAGINA = { data: [ARTICLES[0]], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ArticuloService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('listar sin filtros pide GET /api/articles y devuelve la página completa', async () => {
    const promesa = service.listar();
    const peticion = http.expectOne('/api/articles');
    expect(peticion.request.method).toBe('GET');
    peticion.flush(PAGINA);
    expect(await promesa).toEqual(PAGINA);
  });

  it('listar envía solo los filtros que tienen valor', async () => {
    const promesa = service.listar({ q: 'cámara', categoryId: 3, maxPrice: 100, city: '', condition: undefined });
    const peticion = http.expectOne((p) => p.url === '/api/articles');
    expect(peticion.request.params.keys().sort()).toEqual(['categoryId', 'maxPrice', 'q']);
    expect(peticion.request.params.get('q')).toBe('cámara');
    expect(peticion.request.params.get('categoryId')).toBe('3');
    expect(peticion.request.params.get('maxPrice')).toBe('100');
    peticion.flush(PAGINA);
    await promesa;
  });

  it('obtener pide GET /api/articles/{id} y devuelve el artículo sin envoltorio', async () => {
    const promesa = service.obtener(1);
    http.expectOne('/api/articles/1').flush({ article: ARTICLES[0] });
    expect(await promesa).toEqual(ARTICLES[0]);
  });

  it('obtener falla con el 404 de la API', async () => {
    const promesa = service.obtener(999);
    http
      .expectOne('/api/articles/999')
      .flush({ error: { code: 'NOT_FOUND', message: 'Artículo no encontrado.' } }, { status: 404, statusText: 'Not Found' });
    const error = (await promesa.catch((e: unknown) => e)) as HttpErrorResponse;
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect(error.status).toBe(404);
  });

  it('listarPorVendedor usa ownerId y sort=recent y respeta el orden recibido', async () => {
    const promesa = service.listarPorVendedor(3);
    const peticion = http.expectOne((p) => p.url === '/api/articles');
    expect(peticion.request.params.get('ownerId')).toBe('3');
    expect(peticion.request.params.get('sort')).toBe('recent');
    expect(peticion.request.params.get('pageSize')).toBe('100');
    const recibidos = [{ ...ARTICLES[0], id: 2 }, { ...ARTICLES[0], id: 7 }];
    peticion.flush({ data: recibidos, pagination: PAGINA.pagination });
    expect((await promesa).map((a) => a.id)).toEqual([2, 7]);
  });

  it('listarMios pide GET /api/articles/mine con el token y devuelve los artículos', async () => {
    sessionStorage.setItem('chispapp_access_token', 'token-de-prueba');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const servicioConSesion = TestBed.inject(ArticuloService);
    const httpConSesion = TestBed.inject(HttpTestingController);

    const promesa = servicioConSesion.listarMios();
    const peticion = httpConSesion.expectOne((p) => p.url === '/api/articles/mine');
    expect(peticion.request.method).toBe('GET');
    // 100 es el máximo que admite la API en una sola página.
    expect(peticion.request.params.get('pageSize')).toBe('100');
    expect(peticion.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    peticion.flush(PAGINA);
    expect(await promesa).toEqual(PAGINA.data);

    sessionStorage.removeItem('chispapp_access_token');
  });

  describe('con sesión iniciada', () => {
    const DATOS: ArticleInput = {
      title: 'FALSO · Mesa', description: 'Dato falso.', price: 40, categoryId: 1,
      condition: 'good', city: 'Valencia', status: 'draft',
    };
    let servicioConSesion: ArticuloService;
    let httpConSesion: HttpTestingController;

    beforeEach(() => {
      sessionStorage.setItem('chispapp_access_token', 'token-de-prueba');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
      servicioConSesion = TestBed.inject(ArticuloService);
      httpConSesion = TestBed.inject(HttpTestingController);
    });

    afterEach(() => sessionStorage.removeItem('chispapp_access_token'));

    // GET /api/articles/{id} solo devuelve artículos publicados, así que un borrador se busca dentro de mine.
    it('obtenerMio busca el artículo por id dentro de GET /api/articles/mine', async () => {
      const mios = [{ ...ARTICLES[0], id: 901, status: 'draft' as const }, { ...ARTICLES[0], id: 902 }];
      const promesa = servicioConSesion.obtenerMio(901);
      const peticion = httpConSesion.expectOne((p) => p.url === '/api/articles/mine');
      expect(peticion.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
      peticion.flush({ data: mios, pagination: PAGINA.pagination });
      expect(await promesa).toEqual(mios[0]);
    });

    it('obtenerMio falla si el artículo no está entre los míos', async () => {
      const promesa = servicioConSesion.obtenerMio(999);
      httpConSesion.expectOne((p) => p.url === '/api/articles/mine').flush(PAGINA);
      const error = (await promesa.catch((e: unknown) => e)) as Error;
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe('Artículo no encontrado.');
    });

    it('crear con foto la envía en el campo images', async () => {
      const foto = new File(['x'], 'foto.png', { type: 'image/png' });
      const promesa = servicioConSesion.crear(DATOS, foto);
      const peticion = httpConSesion.expectOne('/api/articles');
      const cuerpo = peticion.request.body as FormData;
      expect(cuerpo.get('images')).toBeInstanceOf(File);
      expect((cuerpo.get('images') as File).name).toBe('foto.png');
      peticion.flush({}, { status: 201, statusText: 'Created' });
      await promesa;
    });

    it('crear sin foto no envía el campo images', async () => {
      const promesa = servicioConSesion.crear(DATOS, null);
      const peticion = httpConSesion.expectOne('/api/articles');
      expect((peticion.request.body as FormData).has('images')).toBe(false);
      peticion.flush({}, { status: 201, statusText: 'Created' });
      await promesa;
    });

    it('editar con foto la envía en el campo images', async () => {
      const foto = new File(['x'], 'nueva.jpg', { type: 'image/jpeg' });
      const promesa = servicioConSesion.editar(901, DATOS, foto);
      const peticion = httpConSesion.expectOne('/api/articles/901');
      expect((peticion.request.body as FormData).get('images')).toBeInstanceOf(File);
      peticion.flush({});
      await promesa;
    });

    it('crear envía POST /api/articles como formulario con el token', async () => {
      const promesa = servicioConSesion.crear(DATOS);
      const peticion = httpConSesion.expectOne('/api/articles');
      expect(peticion.request.method).toBe('POST');
      expect(peticion.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
      const cuerpo = peticion.request.body as FormData;
      expect(cuerpo).toBeInstanceOf(FormData);
      expect(cuerpo.get('title')).toBe('FALSO · Mesa');
      expect(cuerpo.get('price')).toBe('40');
      expect(cuerpo.get('categoryId')).toBe('1');
      expect(cuerpo.get('status')).toBe('draft');
      peticion.flush({ article: ARTICLES[0] }, { status: 201, statusText: 'Created' });
      await promesa;
    });

    it('editar envía PATCH /api/articles/{id} como formulario con el token', async () => {
      const promesa = servicioConSesion.editar(901, DATOS);
      const peticion = httpConSesion.expectOne('/api/articles/901');
      expect(peticion.request.method).toBe('PATCH');
      expect(peticion.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
      expect((peticion.request.body as FormData).get('city')).toBe('Valencia');
      peticion.flush({});
      await promesa;
    });
  });

  describe('ventas reales', () => {
    let servicioVentas: ArticuloService;
    let httpVentas: HttpTestingController;

    beforeEach(() => {
      sessionStorage.setItem('chispapp_access_token', 'token-de-prueba');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      servicioVentas = TestBed.inject(ArticuloService);
      httpVentas = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpVentas.verify();
      sessionStorage.removeItem('chispapp_access_token');
    });

    it('obtiene compradores interesados con autorización', async () => {
      const compradores = [{ buyerId: 7, buyerName: 'Ana García' }];

      const promesa = servicioVentas.listarCompradores(15);
      const peticion = httpVentas.expectOne('/api/articles/15/buyers');

      expect(peticion.request.method).toBe('GET');
      expect(peticion.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');

      peticion.flush({ data: compradores });

      expect(await promesa).toEqual(compradores);
    });

    it('marca un artículo como vendido al comprador seleccionado', async () => {
      const promesa = servicioVentas.marcarVendido(15, 7);
      const peticion = httpVentas.expectOne('/api/articles/15/sold');

      expect(peticion.request.method).toBe('POST');
      expect(peticion.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
      expect(peticion.request.body).toEqual({ buyerId: 7 });

      peticion.flush(null);

      await expect(promesa).resolves.toBeUndefined();
    });

    it('rechaza compradores con identificadores inválidos', async () => {
      for (const buyerId of [0, -1, 1.5, Number.NaN]) {
        await expect(servicioVentas.marcarVendido(15, buyerId)).rejects.toThrow(
          'Selecciona un comprador valido.'
        );
      }

      httpVentas.expectNone('/api/articles/15/sold');
    });
  });
  describe('compras y valoraciones reales', () => {
    let servicioCompras: ArticuloService;
    let httpCompras: HttpTestingController;

    beforeEach(() => {
      sessionStorage.setItem('chispapp_access_token', 'token-de-prueba');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()],
      });
      servicioCompras = TestBed.inject(ArticuloService);
      httpCompras = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpCompras.verify();
      sessionStorage.removeItem('chispapp_access_token');
    });

    it('listarCompras consulta las compras reales con el token', async () => {
      const compras = [
        { article: { ...ARTICLES[0], id: 911, status: 'sold' as const }, rating: null },
        { article: { ...ARTICLES[0], id: 912, status: 'sold' as const }, rating: 4 },
      ];

      const promesa = servicioCompras.listarCompras();
      const peticion = httpCompras.expectOne('/api/articles/purchases');

      expect(peticion.request.method).toBe('GET');
      expect(peticion.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');

      peticion.flush({ data: compras });

      expect(await promesa).toEqual(compras);
    });

    it('envia la valoracion real con la nota y el token', async () => {
      const promesa = servicioCompras.valorar(911, 5);
      const peticion = httpCompras.expectOne('/api/articles/911/ratings');

      expect(peticion.request.method).toBe('POST');
      expect(peticion.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
      expect(peticion.request.body).toEqual({ score: 5 });

      peticion.flush(
        { rating: { id: 1, articleId: 911, buyerId: 7, score: 5 } },
        { status: 201, statusText: 'Created' }
      );

      await expect(promesa).resolves.toBeUndefined();
    });

    it('rechaza notas fuera del rango sin llamar a la API', async () => {
      for (const nota of [0, 6, 2.5, Number.NaN]) {
        const error = await servicioCompras.valorar(911, nota).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(HttpErrorResponse);
        expect((error as HttpErrorResponse).status).toBe(400);
      }

      httpCompras.expectNone('/api/articles/911/ratings');
    });

    it.each([
      [403, 'Forbidden'],
      [404, 'Not Found'],
      [409, 'Conflict'],
    ])('propaga el error %i del backend', async (estado, texto) => {
      const promesa = servicioCompras.valorar(911, 4);
      const peticion = httpCompras.expectOne('/api/articles/911/ratings');

      peticion.flush(
        { error: { code: 'ERROR', message: 'No se puede valorar.' } },
        { status: estado, statusText: texto }
      );

      const error = await promesa.catch((e: unknown) => e);
      expect(error).toBeInstanceOf(HttpErrorResponse);
      expect((error as HttpErrorResponse).status).toBe(estado);
    });
  });
});
