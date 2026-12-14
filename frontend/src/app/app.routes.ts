
import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/auth/auth.guard';
import { Administracion } from './pages/administracion/administracion';
import { Demo } from './pages/demo/demo';
import { Explorar } from './pages/explorar/explorar';
import { Ficha } from './pages/ficha/ficha';
import { FormularioArticulo } from './pages/formulario-articulo/formulario-articulo';
import { MisArticulos } from './pages/mis-articulos/mis-articulos';
import { MisCompras } from './pages/mis-compras/mis-compras';
import { MisFavoritos } from './pages/mis-favoritos/mis-favoritos';
import { Moderacion } from './pages/moderacion/moderacion';
import { Perfil } from './pages/perfil/perfil';
import { Portada } from './pages/portada/portada';
import { Registro } from './pages/registro/registro';
import { Valorar } from './pages/valorar/valorar';
import { Login } from './pages/login/login';

export const routes: Routes = [
  { path: '', component: Portada, title: 'ChispApp' },
  { path: 'login', component: Login, title: 'Iniciar sesión — ChispApp' },
  { path: 'registro', component: Registro, title: 'Crear cuenta — ChispApp' },
  { path: 'explorar', component: Explorar, title: 'Explorar — ChispApp' },
  { path: 'mis-articulos', component: MisArticulos, title: 'Tus artículos — ChispApp', canActivate: [authGuard, roleGuard], data: { roles: ['user'] } },
  { path: 'mis-articulos/nuevo', component: FormularioArticulo, title: 'Nuevo artículo — ChispApp', canActivate: [authGuard, roleGuard], data: { roles: ['user'] } },
  { path: 'mis-articulos/:id/editar', component: FormularioArticulo, title: 'Editar artículo — ChispApp', canActivate: [authGuard, roleGuard], data: { roles: ['user'] } },
  { path: 'mis-favoritos', component: MisFavoritos, title: 'Mis favoritos — ChispApp', canActivate: [authGuard] },
  { path: 'mis-compras', component: MisCompras, title: 'Tus compras — ChispApp', canActivate: [authGuard, roleGuard], data: { roles: ['user'] } },
  { path: 'mis-compras/:id/valorar', component: Valorar, title: 'Valorar compra — ChispApp', canActivate: [authGuard, roleGuard], data: { roles: ['user'] } },
  { path: 'moderacion', component: Moderacion, title: 'Reportes — ChispApp', canActivate: [authGuard, roleGuard], data: { roles: ['moderator' , 'admin'] } },
  { path: 'administracion', component: Administracion, title: 'Gestión — ChispApp', canActivate: [authGuard, roleGuard], data: { roles: ['admin'] } },
  { path: 'demo', component: Demo, title: 'Endpoints — ChispApp' },
  { path: 'articulos/:id', component: Ficha, title: 'Artículo — ChispApp' },
  { path: 'perfiles/:id', component: Perfil, title: 'Perfil — ChispApp' },
  { path: '**', redirectTo: '' },
];
