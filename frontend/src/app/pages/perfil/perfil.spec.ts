import { FavoritosService } from '../../core/services/favoritos.service';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../core/auth/auth.service';
import { ARTICLES, CATEGORIES, USERS } from '../../core/mocks/datos-prueba';
import { PublicProfile } from '../../core/models/public-profile';
import { ArticuloService } from '../../core/services/articulo.service';
import { CategoriaService } from '../../core/services/categoria.service';
import { UsuarioService } from '../../core/services/usuario.service';
import { Perfil } from './perfil';

const NEREA = USERS[2];
const SUS_ARTICULOS = ARTICLES.filter((a) => a.ownerId === NEREA.id);

/** Deja que terminen las promesas pendientes y repinta la pantalla. */
async function esperar(harness: RouterTestingHarness): Promise<void> {
  harness.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  harness.detectChanges();
}

describe('Perfil público', () => {
  const obtenerUsuario = vi.fn();
  const listarPorVendedor = vi.fn();
  const listarCategorias = vi.fn();
  const actualizarPropio = vi.fn();
  /** El usuario con la sesión iniciada; null si no hay sesión. */
  let sesion: { id: number } | null = null;

  beforeEach(() => {
    sesion = null;
    actualizarPropio.mockReset().mockResolvedValue(NEREA);
    obtenerUsuario.mockReset().mockResolvedValue(NEREA);
    listarPorVendedor.mockReset().mockResolvedValue(SUS_ARTICULOS);
    listarCategorias.mockReset().mockResolvedValue(CATEGORIES);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'perfiles/:id', component: Perfil }], withComponentInputBinding()),
        { provide: ArticuloService, useValue: { listarPorVendedor } },
        { provide: CategoriaService, useValue: { listar: listarCategorias } },
        { provide: UsuarioService, useValue: { obtener: obtenerUsuario, actualizarPropio } },
        { provide: AuthService, useValue: { currentUser: () => sesion } },
        {
          provide: FavoritosService,
          useValue: {
            estaMarcado: () => false,
            alternar: vi.fn(),
            cargar: vi.fn(),
          },
        },
      ],
    });
  });

  async function abrir(url = '/perfiles/3') {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, Perfil);
    await esperar(harness);
    return { harness, raiz: harness.routeNativeElement as HTMLElement };
  }

  function con(cambios: Partial<PublicProfile>): void {
    obtenerUsuario.mockResolvedValue({ ...NEREA, ...cambios });
  }

  it('muestra los datos públicos del vendedor', async () => {
    const { raiz } = await abrir();
    const texto = raiz.textContent ?? '';
    expect(obtenerUsuario).toHaveBeenCalledWith(3);
    expect(texto).toContain('← Volver a explorar');
    expect(raiz.querySelector('h1')?.textContent).toContain('Nerea');
    expect(texto).toContain('⌖ Valencia · ⭐ 5,0 (21 valoraciones)');
    expect(texto).toContain('Perfil público. El email no se muestra.');
    expect(texto).toContain('Siempre en bici.');
    expect(raiz.querySelector('.avatar')?.textContent?.trim()).toBe('N');
  });

  it('no muestra alias, direcciones de correo ni teléfono', async () => {
    const { raiz } = await abrir();
    expect(raiz.querySelector('h1')?.textContent).toContain('Nerea');
    expect(raiz.textContent).not.toMatch(/@|nerea|teléfono/);
  });

  it('muestra sus artículos publicados con articulo-card', async () => {
    const { raiz } = await abrir();
    expect(listarPorVendedor).toHaveBeenCalledWith(3);
    expect(raiz.textContent).toContain('Artículos publicados');
    const tarjetas = raiz.querySelectorAll('.cards app-articulo-card');
    expect(tarjetas.length).toBe(1);
    expect(tarjetas[0].textContent).toContain('Bicicleta urbana');
    expect(tarjetas[0].querySelector('a')?.getAttribute('href')).toBe('/articulos/3');
  });

  it('pasa a la tarjeta el emoji de la categoría del artículo', async () => {
    listarPorVendedor.mockResolvedValue([{ ...SUS_ARTICULOS[0], images: [] }]);
    const { raiz } = await abrir();
    expect(raiz.querySelector('.cards .emojiFallback')?.textContent).toBe('🚲');
  });

  it('muestra las tarjetas aunque fallen las categorías', async () => {
    listarCategorias.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    const { raiz } = await abrir();
    expect(raiz.querySelectorAll('app-articulo-card').length).toBe(1);
  });

  it('usa textos alternativos si faltan ciudad y valoraciones, y omite la biografía', async () => {
    con({ city: null, bio: null, ratingCount: 0, ratingAverage: 0 });
    const { raiz } = await abrir();
    expect(raiz.textContent).toContain('⌖ Ubicación sin indicar · Sin valoraciones todavía');
    expect(raiz.querySelector('.perfil-bio')).toBeNull();
  });

  it('dice «1 valoración» en singular cuando solo tiene una', async () => {
    con({ ratingCount: 1, ratingAverage: 4 });
    const { raiz } = await abrir();
    expect(raiz.textContent).toContain('⭐ 4,0 (1 valoración)');
    expect(raiz.textContent).not.toContain('1 valoraciones');
  });

  it('muestra la foto del avatar y vuelve a la inicial si falla', async () => {
    con({ avatarUrl: 'https://example.test/nerea.jpg' });
    const { harness, raiz } = await abrir();
    const foto = raiz.querySelector('.avatar img');
    expect(foto?.getAttribute('src')).toBe('https://example.test/nerea.jpg');
    foto?.dispatchEvent(new Event('error'));
    harness.detectChanges();
    expect(raiz.querySelector('.avatar img')).toBeNull();
    expect(raiz.querySelector('.avatar')?.textContent?.trim()).toBe('N');
  });

  it('avisa si el vendedor no tiene artículos publicados', async () => {
    listarPorVendedor.mockResolvedValue([]);
    const { raiz } = await abrir();
    expect(raiz.textContent).toContain('Este vendedor todavía no tiene artículos publicados.');
  });

  it('muestra el perfil con un error en la lista si fallan solo los artículos', async () => {
    listarPorVendedor.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    const { raiz } = await abrir();
    expect(raiz.querySelector('h1')?.textContent).toContain('Nerea');
    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain('No se han podido cargar sus artículos');
    expect(raiz.textContent).not.toContain('todavía no tiene artículos');
  });

  it('muestra «Perfil no encontrado.» si la API responde 404', async () => {
    obtenerUsuario.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    const { raiz } = await abrir('/perfiles/999');
    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain('Perfil no encontrado.');
    expect(raiz.querySelector('h1')).toBeNull();
  });

  it('muestra un error genérico si falla el perfil', async () => {
    obtenerUsuario.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    const { raiz } = await abrir();
    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain(
      'No se ha podido cargar el perfil. Inténtalo de nuevo.',
    );
  });

  it('muestra el estado cargando mientras llega la respuesta', async () => {
    obtenerUsuario.mockReturnValue(new Promise(() => {}));
    const { raiz } = await abrir();
    expect(raiz.textContent).toContain('Cargando');
    expect(raiz.querySelector('h1')).toBeNull();
  });

  it('no consulta nada si el id no es un entero positivo', async () => {
    const { raiz } = await abrir('/perfiles/abc');
    expect(obtenerUsuario).not.toHaveBeenCalled();
    expect(listarPorVendedor).not.toHaveBeenCalled();
    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain('Perfil no encontrado.');
  });

  it('se actualiza al cambiar el id y recupera la foto del nuevo vendedor', async () => {
    obtenerUsuario.mockImplementation(async (id: number) => ({
      ...(USERS.find((u) => u.id === id) as PublicProfile),
      avatarUrl: `https://example.test/${id}.jpg`,
    }));
    const { harness, raiz } = await abrir();
    raiz.querySelector('.avatar img')?.dispatchEvent(new Event('error'));
    harness.detectChanges();
    await harness.navigateByUrl('/perfiles/1');
    await esperar(harness);
    expect(raiz.querySelector('h1')?.textContent).toContain('Álex');
    expect(raiz.querySelector('.avatar img')?.getAttribute('src')).toBe('https://example.test/1.jpg');
    expect(listarPorVendedor).toHaveBeenLastCalledWith(1);
  });

  it('ignora una respuesta que llega tarde de un vendedor anterior', async () => {
    let responderTarde: (u: PublicProfile) => void = () => {};
    obtenerUsuario.mockReturnValueOnce(new Promise<PublicProfile>((resolve) => (responderTarde = resolve)));
    obtenerUsuario.mockResolvedValue(USERS[0]);
    const { harness } = await abrir('/perfiles/3');
    await harness.navigateByUrl('/perfiles/1');
    await esperar(harness);
    responderTarde(NEREA);
    await esperar(harness);
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(USERS[0].name);
  });
  describe('editar mi perfil', () => {
    function escribir(raiz: HTMLElement, nombre: string, valor: string): void {
      const campo = raiz.querySelector(`[formControlName="${nombre}"]`) as HTMLInputElement;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    }

    async function guardar(harness: RouterTestingHarness, raiz: HTMLElement): Promise<void> {
      (raiz.querySelector('form button[type="submit"]') as HTMLButtonElement).click();
      await esperar(harness);
    }

    it('no muestra el formulario si no hay sesión', async () => {
      const { raiz } = await abrir();
      expect(raiz.querySelector('form')).toBeNull();
    });

    it('no muestra el formulario en el perfil de otra persona', async () => {
      sesion = { id: 1 };
      const { raiz } = await abrir('/perfiles/3');
      expect(raiz.querySelector('h1')?.textContent).toContain('Nerea');
      expect(raiz.querySelector('form')).toBeNull();
    });

    it('en mi propio perfil muestra el formulario con mis datos', async () => {
      sesion = { id: 3 };
      con({ avatarUrl: 'https://example.test/nerea.jpg' });
      const { raiz } = await abrir('/perfiles/3');
      const valor = (nombre: string) => (raiz.querySelector(`[formControlName="${nombre}"]`) as HTMLInputElement).value;
      expect(valor('username')).toBe('nerea');
      expect(valor('bio')).toBe('Siempre en bici.');
      expect(valor('city')).toBe('Valencia');
      expect(valor('avatarUrl')).toBe('https://example.test/nerea.jpg');
    });

    it('guarda los cambios con actualizarPropio y el perfil muestra la ciudad nueva', async () => {
      sesion = { id: 3 };
      // La API devuelve el usuario sin las valoraciones (a 0): el perfil debe conservar las que ya tenía.
      actualizarPropio.mockResolvedValue({ ...NEREA, city: 'Sevilla', ratingAverage: 0, ratingCount: 0 });
      const { harness, raiz } = await abrir('/perfiles/3');
      escribir(raiz, 'username', 'nerea_77');
      escribir(raiz, 'bio', 'Ahora en Sevilla.');
      escribir(raiz, 'city', 'Sevilla');
      escribir(raiz, 'avatarUrl', 'https://example.test/nueva.jpg');
      await guardar(harness, raiz);
      expect(actualizarPropio).toHaveBeenCalledWith({
        username: 'nerea_77', bio: 'Ahora en Sevilla.', city: 'Sevilla', avatarUrl: 'https://example.test/nueva.jpg',
      });
      expect(raiz.textContent).toContain('Perfil actualizado.');
      expect(raiz.textContent).toContain('⌖ Sevilla · ⭐ 5,0 (21 valoraciones)');
    });

    it('envía null en la biografía, la ciudad y la foto si se dejan vacías', async () => {
      sesion = { id: 3 };
      const { harness, raiz } = await abrir('/perfiles/3');
      escribir(raiz, 'bio', '');
      escribir(raiz, 'city', '');
      escribir(raiz, 'avatarUrl', '');
      await guardar(harness, raiz);
      expect(actualizarPropio).toHaveBeenCalledWith({ username: 'nerea', bio: null, city: null, avatarUrl: null });
    });

    it('con un nombre de usuario no válido no envía y muestra el error', async () => {
      sesion = { id: 3 };
      const { harness, raiz } = await abrir('/perfiles/3');
      escribir(raiz, 'username', 'a b');
      await guardar(harness, raiz);
      expect(actualizarPropio).not.toHaveBeenCalled();
      expect(raiz.textContent).toContain('El nombre de usuario tiene de 3 a 40 caracteres: letras, números, punto, guion y guion bajo.');
    });

    it('con una foto que no es una dirección web no envía y muestra el error', async () => {
      sesion = { id: 3 };
      const { harness, raiz } = await abrir('/perfiles/3');
      escribir(raiz, 'avatarUrl', 'mi-foto.jpg');
      await guardar(harness, raiz);
      expect(actualizarPropio).not.toHaveBeenCalled();
      expect(raiz.textContent).toContain('La foto debe ser una dirección web que empiece por http:// o https://.');
    });

    it('si el nombre de usuario ya existe (409), lo dice', async () => {
      sesion = { id: 3 };
      actualizarPropio.mockRejectedValue(new HttpErrorResponse({ status: 409 }));
      const { harness, raiz } = await abrir('/perfiles/3');
      await guardar(harness, raiz);
      expect(raiz.querySelector('form [role="alert"]')?.textContent).toContain('Ese nombre de usuario ya está en uso.');
      expect(raiz.textContent).not.toContain('Perfil actualizado.');
    });

    it('si falla por otro motivo, muestra un error genérico', async () => {
      sesion = { id: 3 };
      actualizarPropio.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
      const { harness, raiz } = await abrir('/perfiles/3');
      await guardar(harness, raiz);
      expect(raiz.querySelector('form [role="alert"]')?.textContent).toContain(
        'No se ha podido guardar el perfil. Inténtalo de nuevo.',
      );
    });
  });
});
