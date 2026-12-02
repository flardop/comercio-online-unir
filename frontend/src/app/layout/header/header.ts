import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { rutaPorRol } from '../../core/auth/ruta-por-rol';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './header.html',
})
export class Header {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected readonly usuarioActual = this.auth.currentUser;

  protected readonly inicio = computed(() => {
    const rol = this.auth.currentUser()?.role;
    return rol ? rutaPorRol(rol) : null;
  });

  protected readonly visible = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => this.muestraCabecera(event.urlAfterRedirects)),
      startWith(this.muestraCabecera(this.router.url)),
    ),
    { initialValue: false },
  );

  buscar(texto: string): void {
    const q = texto.trim();

    void this.router.navigate(['/explorar'], {
      queryParams: q ? { q } : {},
    });
  }

  salir(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/');
  }

  private muestraCabecera(url: string): boolean {
    const path = url.split('?')[0];
    return path !== '/' && path !== '/registro';
  }
}
