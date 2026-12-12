import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, interval, map, startWith } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { rutaPorRol } from '../../core/auth/ruta-por-rol';
import { Aviso } from '../../core/models/notification';
import { NotificacionService } from '../../core/services/notificacion.service';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly notificaciones = inject(NotificacionService);

  protected readonly usuarioActual = this.auth.currentUser;
  protected readonly avisos = signal<Aviso[]>([]);
  protected readonly pendientes = computed(() => this.avisos().filter((aviso) => !aviso.read).length);
  private avisosAbiertos = false;
  private consulta = 0;

  protected readonly inicio = computed(() => {
    const rol = this.auth.currentUser()?.role;
    return rol ? rutaPorRol(rol) : null;
  });

  protected readonly rutaActual = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: '' },
  );

  protected readonly visible = computed(() => this.muestraCabecera(this.rutaActual()));

  constructor() {
    effect(() => {
      const id = this.auth.currentUser()?.id;
      this.rutaActual();
      if (!id) {
        this.avisos.set([]);
        return;
      }
      void this.cargarAvisos();
    });

    interval(15000).pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.auth.currentUser()?.id) {
        void this.cargarAvisos();
      }
    });
  }

  buscar(texto: string): void {
    const q = texto.trim();

    void this.router.navigate(['/explorar'], {
      queryParams: q ? { q } : {},
    });
  }

  alCambiarAvisos(evento: Event): void {
    const abierto = (evento.target as HTMLDetailsElement).open;
    this.avisosAbiertos = abierto;
    if (abierto) {
      if (this.pendientes() === 0) return;
      this.avisos.update((lista) => lista.map((aviso) => ({ ...aviso, read: true })));
      void this.notificaciones.marcarLeidos();
      return;
    }
    this.consulta += 1;
    this.avisos.set([]);
  }

  salir(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/');
  }

  private async cargarAvisos(): Promise<void> {
    if (this.avisosAbiertos) return;
    const consulta = ++this.consulta;
    try {
      const lista = await this.notificaciones.listar();
      if (consulta !== this.consulta || this.avisosAbiertos) return;
      this.avisos.set(lista);
    } catch {
      if (consulta === this.consulta) this.avisos.set([]);
    }
  }

  private muestraCabecera(url: string): boolean {
    const path = url.split('?')[0];
    return path !== '/' && path !== '/registro';
  }
}
