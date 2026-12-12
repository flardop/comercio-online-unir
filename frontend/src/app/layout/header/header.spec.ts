import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AuthUser } from '../../core/auth/auth.models';
import { NotificacionService } from '../../core/services/notificacion.service';
import { Header } from './header';

const NORA: AuthUser = {
  id: 3,
  email: 'nora@correo.com',
  username: 'nora_admin',
  name: 'Nora Salas',
  role: 'admin',
};

describe('Header avisos', () => {
  const listar = vi.fn();
  const marcarLeidos = vi.fn();
  const currentUser = signal<AuthUser | null>(NORA);

  beforeEach(async () => {
    listar.mockReset().mockResolvedValue([
      { id: 1, message: 'Tu artículo «Auriculares inalámbricos» ha sido retirado.', read: false, createdAt: '2026-12-09T11:04:00.000Z' },
    ]);
    marcarLeidos.mockReset().mockResolvedValue(undefined);
    currentUser.set(NORA);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'explorar', children: [] }]),
        { provide: AuthService, useValue: { currentUser, logout: vi.fn() } },
        { provide: NotificacionService, useValue: { listar, marcarLeidos } },
      ],
    });
    await TestBed.inject(Router).navigateByUrl('/explorar');
  });

  it('al cerrarlos no vuelve a mostrar el aviso y deja el menú', async () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    expect(raiz.textContent).toContain('Avisos (1)');

    const avisos = raiz.querySelector('details') as HTMLDetailsElement;
    avisos.open = true;
    avisos.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    expect(marcarLeidos).toHaveBeenCalled();
    expect(raiz.textContent).toContain('ha sido retirado');
    expect(raiz.textContent).not.toContain('Avisos (1)');

    avisos.open = false;
    avisos.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    expect(raiz.textContent).toContain('Avisos');
    expect(raiz.textContent).not.toContain('ha sido retirado');
    expect(raiz.textContent).toContain('No tienes avisos.');
  });
});
