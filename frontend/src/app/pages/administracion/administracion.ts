import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CategoriaAdmin, EstadisticasAdmin, RolAdmin, UsuarioAdmin } from '../../core/models/admin';
import { AdministracionService } from '../../core/services/administracion.service';
import { EstadoCarga } from '../../shared/estado-carga/estado-carga';

const ESTADISTICAS_VACIAS: EstadisticasAdmin = {
  publishedArticles: 0,
  activeUsers: 0,
  handledReports: 0,
  soldArticles: 0,
};

@Component({
  selector: 'app-administracion',
  imports: [RouterLink, EstadoCarga],
  templateUrl: './administracion.html',
  styleUrl: './administracion.css',
})
export class Administracion {
  private readonly administracion = inject(AdministracionService);
  private readonly auth = inject(AuthService);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly estadisticas = signal<EstadisticasAdmin>(ESTADISTICAS_VACIAS);
  protected readonly usuarios = signal<UsuarioAdmin[]>([]);
  protected readonly roles = signal<RolAdmin[]>([]);
  protected readonly categorias = signal<CategoriaAdmin[]>([]);
  protected readonly nombreCategoria = signal('');
  protected readonly guardando = signal<number | 'categoria' | null>(null);

  constructor() {
    void this.cargar();
  }

  protected esUnoMismo(id: number): boolean {
    return this.auth.currentUser()?.id === id;
  }

  protected etiquetaRol(nombre: string): string {
    const etiquetas: Record<string, string> = {
      user: 'Usuario',
      usuario: 'Usuario',
      moderator: 'Moderador',
      moderador: 'Moderador',
      admin: 'Administrador',
      administrador: 'Administrador',
    };
    return etiquetas[nombre] ?? nombre;
  }

  protected etiquetaEstado(estado: UsuarioAdmin['status']): string {
    const etiquetas: Record<UsuarioAdmin['status'], string> = {
      activo: 'Activo',
      bloqueado: 'Bloqueado',
      pendiente_verificacion: 'Pendiente',
      eliminado: 'Eliminado',
    };
    return etiquetas[estado];
  }

  protected async cambiarRol(usuario: UsuarioAdmin, role: string): Promise<void> {
    if (role !== 'user' && role !== 'moderator' && role !== 'admin') return;
    if (role === usuario.role) return;
    await this.aplicar(usuario.id, () => this.administracion.cambiarUsuario(usuario.id, { role }));
  }

  protected async cambiarEstado(usuario: UsuarioAdmin): Promise<void> {
    const status = usuario.status === 'bloqueado' ? 'activo' : 'bloqueado';
    await this.aplicar(usuario.id, () => this.administracion.cambiarUsuario(usuario.id, { status }));
  }

  protected async crearCategoria(): Promise<void> {
    const name = this.nombreCategoria().trim();
    if (name.length < 2) {
      this.aviso.set('Escribe un nombre de al menos 2 caracteres.');
      return;
    }
    this.guardando.set('categoria');
    this.aviso.set(null);
    try {
      await this.administracion.crearCategoria(name);
      this.nombreCategoria.set('');
      await this.refrescar();
    } catch (error) {
      this.aviso.set(mensaje(error, 'No se ha podido crear la categoría.'));
    } finally {
      this.guardando.set(null);
    }
  }

  protected async cambiarCategoria(categoria: CategoriaAdmin): Promise<void> {
    this.guardando.set(categoria.id);
    this.aviso.set(null);
    try {
      await this.administracion.cambiarCategoria(categoria.id, { isActive: !categoria.isActive });
      await this.refrescar();
    } catch (error) {
      this.aviso.set(mensaje(error, 'No se ha podido actualizar la categoría.'));
    } finally {
      this.guardando.set(null);
    }

  }

  protected async darDeBajaUsuario(usuario: UsuarioAdmin): Promise<void> {
      if (usuario.status === 'eliminado' || this.esUnoMismo(usuario.id)) return;

      if (!window.confirm(`¿Dar de baja la cuenta de ${usuario.email}?`)) return;

      await this.aplicar(usuario.id, () => this.administracion.cambiarUsuario(usuario.id, { status: 'eliminado' }),);
    }

protected async renombrarCategoria(categoria: CategoriaAdmin): Promise<void> {
    const nuevoNombre = window.prompt('Nuevo nombre de la categoría:', categoria.name)?.trim();

    if (!nuevoNombre || nuevoNombre === categoria.name) return;

    await this.aplicar(categoria.id, () => this.administracion.cambiarCategoria(categoria.id, { name: nuevoNombre }));
  }

  protected async eliminarCategoria(categoria: CategoriaAdmin): Promise<void> {
    if (!window.confirm(`¿Eliminar la categoría "${categoria.name}"?`)) return;
    await this.aplicar(categoria.id, () => this.administracion.eliminarCategoria(categoria.id));
  }

  private async aplicar(id: number, accion: () => Promise<unknown>): Promise<void> {
    this.guardando.set(id);
    this.aviso.set(null);
    try {
      await accion();
      await this.refrescar();
    } catch (error) {
      this.aviso.set(mensaje(error, 'No se ha podido guardar el cambio.'));
      await this.refrescar().catch(() => undefined);
    } finally {
      this.guardando.set(null);
    }
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      await this.refrescar();
    } catch (error) {
      this.error.set(mensaje(error, 'No se ha podido cargar la administración.'));
    } finally {
      this.cargando.set(false);
    }
  }

  private async refrescar(): Promise<void> {
    const [estadisticas, usuarios, roles, categorias] = await Promise.all([
      this.administracion.estadisticas(),
      this.administracion.usuarios(),
      this.administracion.roles(),
      this.administracion.categorias(),
    ]);
    this.estadisticas.set(estadisticas);
    this.usuarios.set(usuarios);
    this.roles.set(roles);
    this.categorias.set(categorias);
  }
}

function mensaje(error: unknown, respaldo: string): string {
  if (error instanceof HttpErrorResponse) {
    const api = error.error?.error?.message;
    if (typeof api === 'string' && api.length > 0) return api;
    if (error.status === 403) return 'No puedes gestionar la plataforma.';
  }
  return respaldo;
}
