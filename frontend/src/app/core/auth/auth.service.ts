
import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Observable, tap, throwError } from 'rxjs';
import {
  AuthUser,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  CurrentUserResponse
} from './auth.models';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  // Servicio HTTP para comunicarnos con el backend
  private readonly http = inject(HttpClient);

  // Endpoints de autenticación
  private readonly apiUrl = '/api/auth';

  // Clave utilizada para guardar el token durante la sesión
  private readonly tokenStorageKey = 'chispapp_access_token';

  // Recuperamos el token si ya existía una sesión
  private readonly accessTokenSignal = signal<string | null>(
    this.leerTokenGuardado()
  );

  // Usuario autenticado actualmente
  private readonly currentUserSignal = signal<AuthUser | null>(null);

  // Información pública de la sesión para otros componentes
  readonly currentUser = this.currentUserSignal.asReadonly();

  // Estado reactivo de autenticación
  readonly isAuthenticated = computed(
    () => this.accessTokenSignal() !== null
  );

  constructor() {
    // Si hay un token guardado, comprobamos su validez
    // y recuperamos los datos del usuario desde el backend.
    if (this.accessTokenSignal()) {
      this.restaurarSesion();
    }
  }

  // Iniciar sesión con email y contraseña
  login(credentials: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(
      `${this.apiUrl}/login`,
      credentials
    ).pipe(
      tap((response) => this.guardarSesion(response))
    );
  }

  // Registrar un usuario nuevo
  register(datos: RegisterRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(
      `${this.apiUrl}/register`,
      datos
    ).pipe(
      tap((response) => this.guardarSesion(response))
    );
  }

  // Obtener los datos del usuario autenticado
  getCurrentUser(): Observable<CurrentUserResponse> {
    const token = this.accessTokenSignal();

    if (!token) {
      return throwError(
        () => new Error('No hay una sesión iniciada.')
      );
    }

    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

    return this.http.get<CurrentUserResponse>(
      `${this.apiUrl}/me`,
      { headers }
    ).pipe(
      tap({
        next: (response) => {
          // Evitamos actualizar el usuario si la sesión
          // ha cambiado mientras se realizaba la petición.
          if (this.accessTokenSignal() === token) {
            this.currentUserSignal.set(response.user);
          }
        },
        error: (error: unknown) => {
          // Un token rechazado por el backend deja de ser válido.
          if (
            error instanceof HttpErrorResponse &&
            error.status === 401 &&
            this.accessTokenSignal() === token
          ) {
            this.logout();
          }
        }
      })
    );
  }

  // Restaurar la sesión al recargar la aplicación
  private restaurarSesion(): void {
    this.getCurrentUser().subscribe({
      next: () => {
        // El usuario ya se ha actualizado en getCurrentUser().
      },
      error: (error: unknown) => {
        // Si hay un error de red o del servidor,
        // no eliminamos el token automáticamente.
        // Si el backend devuelve 401, getCurrentUser()
        // ya habrá cerrado la sesión.
        console.warn(
          'No se ha podido verificar la sesión.',
          error instanceof HttpErrorResponse ? error.status : ''
        );
      }
    });
  }

  // Guardar una sesión después del login o registro
  private guardarSesion(response: LoginResponse): void {
    this.accessTokenSignal.set(response.accessToken);
    this.currentUserSignal.set(response.user);

    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(
          this.tokenStorageKey,
          response.accessToken
        );
      } catch {
        // Si el almacenamiento está bloqueado,
        // la sesión funcionará solamente en memoria.
        console.warn('No se ha podido guardar la sesión.');
      }
    }
  }

  // Leer el token guardado al iniciar Angular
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

  // Cerrar sesión y eliminar todos los datos almacenados
  logout(): void {
    this.accessTokenSignal.set(null);
    this.currentUserSignal.set(null);

    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(this.tokenStorageKey);
      } catch {
        console.warn('No se ha podido limpiar el almacenamiento.');
      }
    }
  }
}
