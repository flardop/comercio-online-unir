
import { Routes } from '@angular/router';
import { Administracion } from './pages/administracion/administracion';
import { Demo } from './pages/demo/demo';
import { Explorar } from './pages/explorar/explorar';
import { Ficha } from './pages/ficha/ficha';
import { MisArticulos } from './pages/mis-articulos/mis-articulos';
import { Moderacion } from './pages/moderacion/moderacion';
import { Perfil } from './pages/perfil/perfil';
import { Portada } from './pages/portada/portada';
import { Registro } from './pages/registro/registro';
import { Login } from './pages/login/login';

export const routes: Routes = [
  { path: '', component: Portada, title: 'ChispApp' },
  { path: 'login', component: Login, title: 'Iniciar sesión — ChispApp' },
  { path: 'registro', component: Registro, title: 'Crear cuenta — ChispApp' },
  { path: 'explorar', component: Explorar, title: 'Explorar — ChispApp' },
  { path: 'mis-articulos', component: MisArticulos, title: 'Tus artículos — ChispApp' },
  { path: 'moderacion', component: Moderacion, title: 'Reportes — ChispApp' },
  { path: 'administracion', component: Administracion, title: 'Gestión — ChispApp' },
  { path: 'demo', component: Demo, title: 'Endpoints — ChispApp' },
  { path: 'articulos/:id', component: Ficha, title: 'Artículo — ChispApp' },
  { path: 'perfiles/:id', component: Perfil, title: 'Perfil — ChispApp' },
  { path: '**', redirectTo: '' },
];
