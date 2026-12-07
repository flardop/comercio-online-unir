import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriaAdmin, EstadisticasAdmin, RolAdmin, UsuarioAdmin } from '../../core/models/admin';
import { AdministracionService } from '../../core/services/administracion.service';
import { Administracion } from './administracion';

const CIFRAS: EstadisticasAdmin = {
  publishedArticles: 5,
  activeUsers: 3,
  handledReports: 0,
  soldArticles: 1,
};

const LUCIA: UsuarioAdmin = {
  id: 1,
  email: 'lucia@correo.com',
  username: 'lucia',
  name: 'Lucía Fernández',
  city: 'Bilbao',
  status: 'activo',
  role: 'user',
};

const ROL: RolAdmin = {
  id: 1,
  name: 'usuario',
  description: 'Puede iniciar sesión y consultar artículos.',
  userCount: 3,
};

const CATEGORIA: CategoriaAdmin = {
  id: 2,
  name: 'Hogar',
  slug: 'hogar',
  isActive: true,
  articleCount: 1,
};

async function esperar(harness: RouterTestingHarness): Promise<void> {
  harness.detectChanges();
  await new Promise((resolve) => setTimeout(resolve));
  harness.detectChanges();
}

describe('Administracion', () => {
  const estadisticas = vi.fn();
  const usuarios = vi.fn();
  const roles = vi.fn();
  const categorias = vi.fn();
  const cambiarUsuario = vi.fn();
  const crearCategoria = vi.fn();
  const cambiarCategoria = vi.fn();
  const sesion = signal({ id: 3, role: 'admin' as const });

  beforeEach(() => {
    estadisticas.mockReset().mockResolvedValue(CIFRAS);
    usuarios.mockReset().mockResolvedValue([LUCIA]);
    roles.mockReset().mockResolvedValue([ROL]);
    categorias.mockReset().mockResolvedValue([CATEGORIA]);
    cambiarUsuario.mockReset().mockResolvedValue({ ...LUCIA, status: 'bloqueado' });
    crearCategoria.mockReset().mockResolvedValue({ ...CATEGORIA, id: 9, name: 'Juguetes', slug: 'juguetes', articleCount: 0 });
    cambiarCategoria.mockReset().mockResolvedValue({ ...CATEGORIA, isActive: false });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'administracion', component: Administracion }]),
        {
          provide: AdministracionService,
          useValue: { estadisticas, usuarios, roles, categorias, cambiarUsuario, crearCategoria, cambiarCategoria },
        },
        { provide: AuthService, useValue: { currentUser: sesion } },
      ],
    });
  });

  async function abrir(): Promise<{ harness: RouterTestingHarness; raiz: HTMLElement }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/administracion', Administracion);
    await esperar(harness);
    return { harness, raiz: harness.routeNativeElement as HTMLElement };
  }

  it('muestra las cifras, los usuarios, los roles y las categorías', async () => {
    const { raiz } = await abrir();
    expect(raiz.textContent).toContain('Artículos publicados');
    expect(raiz.textContent).toContain('5');
    expect(raiz.textContent).toContain('Lucía Fernández');
    expect(raiz.textContent).toContain('lucia@correo.com');
    expect(raiz.textContent).toContain('Usuario');
    expect(raiz.textContent).toContain('3 usuarios');
    expect(raiz.textContent).toContain('Hogar');
  });

  it('bloquea a otro usuario y oculta una categoría', async () => {
    const { harness, raiz } = await abrir();
    const botones = [...raiz.querySelectorAll('button')].map((boton) => boton.textContent?.trim());
    expect(botones).toContain('Bloquear');

    (raiz.querySelector('.fila .outline') as HTMLButtonElement).click();
    await esperar(harness);
    expect(cambiarUsuario).toHaveBeenCalledWith(1, { status: 'bloqueado' });

    const ocultar = [...raiz.querySelectorAll('button')].find((boton) => boton.textContent?.trim() === 'Ocultar');
    ocultar?.click();
    await esperar(harness);
    expect(cambiarCategoria).toHaveBeenCalledWith(2, false);
  });

  it('avisa cuando no se puede cargar', async () => {
    estadisticas.mockRejectedValue(new Error('red'));
    const { raiz } = await abrir();
    expect(raiz.textContent).toContain('No se ha podido cargar la administración.');
    expect(raiz.textContent).not.toContain('Lucía Fernández');
  });
});
