
import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import {
  Observable,
  catchError,
  firstValueFrom,
   tap,
  throwError
 } from 'rxjs';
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

  // HttpClient permite hacer peticiones al backend
  private readonly http = inject(HttpClient);

  // Ruta base de los endpoints de autenticación
  private readonly apiUrl = '/api/auth';
  private readonly storageKey = 'chispapp.accessToken';

  // Guardamos la información de la sesión actual
  private readonly currentUserSignal = signal<AuthUser | null>(null);
  private readonly accessTokenSignal = signal<string | null>(null);
  private readonly sessionReadySignal = signal(false);

  // Permitimos consultar el usuario sin modificarlo desde otros componentes
  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly sessionReady = this.sessionReadySignal.asReadonly();

  // Indicamos si hay una sesión iniciada
  readonly isAuthenticated = () => this.accessTokenSignal() !== null;

  // Enviamos el email y la contraseña al backend
  login(credentials: LoginRequest): Observable<LoginResponse> {

    this.clearSession();

    return this.http.post<LoginResponse>(
      `${this.apiUrl}/login`,
      credentials
    ).pipe(tap((response) => this.guardarSesion(response)));
  }

  register(datos: RegisterRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(
      `${this.apiUrl}/register`,
      datos
    ).pipe(tap((response) => this.guardarSesion(response)));
  }

  // Consultamos los datos del usuario conectado
  getCurrentUser(): Observable<CurrentUserResponse> {
    const token = this.accessTokenSignal();

    if (!token) {
      return throwError(
        () => new HttpErrorResponse({ status: 401, statusText: 'Unauthorized' })
      );
    }

    const headers = new HttpHeaders({
      Authorization: `Bearer ${token ?? ''}`
    });

    return this.http.get<CurrentUserResponse>(
      `${this.apiUrl}/me`,
      { headers }
    ).pipe(
      tap((response) =>
        this.currentUserSignal.set(response.user)),
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401 || error.status === 403) {
          this.clearSession();
        }
        return throwError(() => error);
      })
    );
  }

 async restoreSession(): Promise<void> {
    const token = sessionStorage.getItem(this.storageKey);

    if (!token) {
      this.sessionReadySignal.set(true);
      return;
    }

    this.accessTokenSignal.set(token);

    try {
      await firstValueFrom(this.getCurrentUser());
    } catch (error) {
      if (
        error instanceof HttpErrorResponse &&
        (error.status === 401 || error.status === 403)
      ) {
        this.clearSession();
      }
    } finally {
      this.sessionReadySignal.set(true);
    }
  }
    logout(): void {
      this.clearSession();
      this.accessTokenSignal.set(null);
      this.currentUserSignal.set(null);
    }

  private guardarSesion(response: LoginResponse): void {
    sessionStorage.setItem(this.storageKey, response.accessToken);
    this.accessTokenSignal.set(response.accessToken);
    this.currentUserSignal.set(response.user);
    this.sessionReadySignal.set(true);
  }

  private clearSession(): void {
    sessionStorage.removeItem(this.storageKey);
    this.accessTokenSignal.set(null);
    this.currentUserSignal.set(null);
  }
}
