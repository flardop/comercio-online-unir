import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable, tap, throwError } from 'rxjs';

import {
  AuthUser,
  CurrentUserResponse,
  LoginRequest,
  LoginResponse,
  RegisterRequest
} from './auth.models';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/auth';

  // Tiene que coincidir con la clave usada en auth.service.spec.ts.
  private readonly tokenStorageKey = 'chispapp_access_token';

  private readonly accessTokenSignal = signal<string | null>(
    this.leerTokenGuardado()
  );
  private readonly currentUserSignal = signal<AuthUser | null>(null);

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = () => this.accessTokenSignal() !== null;

  login(credentials: LoginRequest): Observable<LoginResponse> {
    this.logout();

    return this.http
      .post<LoginResponse>(`${this.apiUrl}/login`, credentials)
      .pipe(tap((response) => this.guardarSesion(response)));
  }

  register(datos: RegisterRequest): Observable<LoginResponse> {
    this.logout();

    return this.http
      .post<LoginResponse>(`${this.apiUrl}/register`, datos)
      .pipe(tap((response) => this.guardarSesion(response)));
  }

  getCurrentUser(): Observable<CurrentUserResponse> {
    const token = this.accessTokenSignal();

    if (!token) {
      return throwError(() => new Error('No hay una sesión iniciada.'));
    }

    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

    return this.http
      .get<CurrentUserResponse>(`${this.apiUrl}/me`, { headers })
      .pipe(
        tap({
          next: (response) => {
            if (this.accessTokenSignal() === token) {
              this.currentUserSignal.set(response.user);
            }
          },
          error: (error: unknown) => {
            if (
              error instanceof HttpErrorResponse &&
              (error.status === 401 || error.status === 403) &&
              this.accessTokenSignal() === token
            ) {
              this.logout();
            }
          }
        })
      );
  }

  async comprobarSesion(): Promise<void> {
    const token = this.leerTokenGuardado();

    if (!token) {
      this.accessTokenSignal.set(null);
      this.currentUserSignal.set(null);
      return;
    }

    this.accessTokenSignal.set(token);

    try {
      await firstValueFrom(this.getCurrentUser());
    } catch (error) {
      // Un 401/403 ya cierra la sesión en getCurrentUser().
      // Un fallo de red o 500 conserva el token.
      if (
        !(error instanceof HttpErrorResponse) ||
        (error.status !== 401 && error.status !== 403)
      ) {
        console.warn('No se ha podido verificar la sesión.');
      }
    }
  }

  cabecerasAutorizacion(): HttpHeaders {
    const token = this.accessTokenSignal();
    return new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {});
  }

  logout(): void {
    this.accessTokenSignal.set(null);
    this.currentUserSignal.set(null);

    if (typeof sessionStorage === 'undefined') {
      return;
    }

    try {
      sessionStorage.removeItem(this.tokenStorageKey);
    } catch {
      console.warn('No se pudo limpiar la sesión del almacenamiento.');
    }
  }

  private guardarSesion(response: LoginResponse): void {
    this.accessTokenSignal.set(response.accessToken);
    this.currentUserSignal.set(response.user);

    if (typeof sessionStorage === 'undefined') {
      return;
    }

    try {
      sessionStorage.setItem(this.tokenStorageKey, response.accessToken);
    } catch {
      console.warn('No se pudo guardar la sesión.');
    }
  }

  private leerTokenGuardado(): string | null {
    if (typeof sessionStorage === 'undefined') {
      return null;
    }

    try {
      return sessionStorage.getItem(this.tokenStorageKey);
    } catch {
      return null;
    }
  }
}
