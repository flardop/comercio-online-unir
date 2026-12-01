
import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from './auth.service';
import { AuthUser, LoginResponse } from './auth.models';

describe('AuthService al arrancar', () => {
  const storageKey = 'chispapp_access_token';
  const usuario: AuthUser = {
    id: 1,
    email: 'lucia@correo.com',
    username: 'lucia',
    name: 'Lucía Herrera',
    role: 'user'
  };

  afterEach(() => {
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  it('consulta /auth/me si había un token guardado', async () => {
    sessionStorage.setItem(storageKey, 'token-de-prueba');
    TestBed.configureTestingModule({
      providers: [AuthService, provideHttpClient(), provideHttpClientTesting()]
    });
    const httpMock = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(AuthService);

    const comprobacion = service.comprobarSesion();
    const req = httpMock.expectOne('/api/auth/me');

    expect(req.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    req.flush({ user: usuario });
    await comprobacion;

    expect(service.currentUser()).toEqual(usuario);
    expect(service.isAuthenticated()).toBe(true);
    httpMock.verify();
  });
});

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  const storageKey = 'chispapp_access_token';

  const usuario: AuthUser = {
    id: 1,
    email: 'lucia@correo.com',
    username: 'lucia',
    name: 'Lucía Herrera',
    role: 'user'
  };

  const respuestaLogin: LoginResponse = {
  accessToken: 'token-de-prueba',
  user: usuario
};

  beforeEach(() => {
    sessionStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('comienza sin sesión cuando no existe un token guardado', () => {
    expect(service.isAuthenticated()).toBe(false);
    expect(service.currentUser()).toBeNull();
  });

  it('inicia sesión y guarda el token en sessionStorage', () => {
    service.login({
      email: 'lucia@correo.com',
      password: 'Usuario2026!'
    }).subscribe();

    const req = httpMock.expectOne('/api/auth/login');

    expect(req.request.method).toBe('POST');

    req.flush(respuestaLogin);

    expect(service.isAuthenticated()).toBe(true);
    expect(service.currentUser()).toEqual(usuario);
    expect(sessionStorage.getItem(storageKey)).toBe('token-de-prueba');
  });

  it('registra una cuenta y guarda la sesión', () => {
    service.register({
      email: 'nueva@correo.com',
      username: 'nueva',
      password: 'Prueba2026!',
      name: 'Nueva Usuaria'
    }).subscribe();

    const req = httpMock.expectOne('/api/auth/register');

    expect(req.request.method).toBe('POST');

    req.flush(respuestaLogin);

    expect(service.isAuthenticated()).toBe(true);
    expect(service.currentUser()).toEqual(usuario);
    expect(sessionStorage.getItem(storageKey)).toBe('token-de-prueba');
  });

  it('consulta /auth/me utilizando el token guardado', () => {
    service.login({
      email: 'lucia@correo.com',
      password: 'Usuario2026!'
    }).subscribe();

    httpMock.expectOne('/api/auth/login').flush(respuestaLogin);

    service.getCurrentUser().subscribe();

    const req = httpMock.expectOne('/api/auth/me');

    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Authorization'))
      .toBe('Bearer token-de-prueba');

    req.flush({ user: usuario });

    expect(service.currentUser()).toEqual(usuario);
  });

  it('elimina la sesión al ejecutar logout', () => {
    service.login({
      email: 'lucia@correo.com',
      password: 'Usuario2026!'
    }).subscribe();

    httpMock.expectOne('/api/auth/login').flush(respuestaLogin);

    service.logout();

    expect(service.isAuthenticated()).toBe(false);
    expect(service.currentUser()).toBeNull();
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  });

  it('rechaza consultar /auth/me si no hay sesión', () => {
    let mensajeError = '';

    service.getCurrentUser().subscribe({
      error: (error: Error) => {
        mensajeError = error.message;
      }
    });

    expect(mensajeError).toBe('No hay una sesión iniciada.');
    httpMock.expectNone('/api/auth/me');
  });

  it('elimina el token si el backend devuelve 401', () => {
    service.login({
      email: 'lucia@correo.com',
      password: 'Usuario2026!'
    }).subscribe();

    httpMock.expectOne('/api/auth/login').flush(respuestaLogin);

    service.getCurrentUser().subscribe({
      error: () => {}
    });

    const req = httpMock.expectOne('/api/auth/me');

    req.flush(
      { error: { code: 'UNAUTHENTICATED', message: 'Token inválido' } },
      { status: 401, statusText: 'Unauthorized' }
    );

    expect(service.isAuthenticated()).toBe(false);
    expect(service.currentUser()).toBeNull();
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  });

  it('conserva el token si el backend tiene un error temporal', () => {
    service.login({
      email: 'lucia@correo.com',
      password: 'Usuario2026!'
    }).subscribe();

    httpMock.expectOne('/api/auth/login').flush(respuestaLogin);

    service.getCurrentUser().subscribe({
      error: () => {}
    });

    const req = httpMock.expectOne('/api/auth/me');

    req.flush(
      { error: 'Error interno' },
      { status: 500, statusText: 'Internal Server Error' }
    );

    expect(service.isAuthenticated()).toBe(true);
    expect(sessionStorage.getItem(storageKey)).toBe('token-de-prueba');
  });
});
