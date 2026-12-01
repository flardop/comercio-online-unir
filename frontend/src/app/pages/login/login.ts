
import { Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { rutaPorRol } from '../../core/auth/ruta-por-rol';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html'
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  // Controlamos el estado del formulario
  readonly cargando = signal(false);
  readonly mensajeError = signal('');

  // Campos del formulario con sus validaciones
  readonly formulario = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  protected readonly cuentasPrueba = [
    { rol: 'Usuario', email: 'lucia@correo.com', password: 'Usuario2026!', icono: '🛍️' },
    { rol: 'Moderador', email: 'andres@correo.com', password: 'Moderador2026!', icono: '🛡️' },
    { rol: 'Administrador', email: 'nora@correo.com', password: 'Admin2026!', icono: '⚙️' },
  ] as const;

  rellenar(cuenta: (typeof this.cuentasPrueba)[number]): void {
    this.mensajeError.set('');
    this.formulario.setValue({ email: cuenta.email, password: cuenta.password });
  }

  // Comprobamos los datos y enviamos el login al backend
  iniciarSesion(): void {
    this.mensajeError.set('');

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    this.cargando.set(true);

    this.authService.login(this.formulario.getRawValue())
      .pipe(finalize(() => this.cargando.set(false)))
      .subscribe({
        next: (respuesta) => {
          void this.router.navigateByUrl(rutaPorRol(respuesta.user.role));
        },
        error: (error: HttpErrorResponse) => {
          const mensajeApi = error.error?.error?.message;
          if (error.status === 401) {
            this.mensajeError.set('El correo o la contraseña no son correctos.');
          } else if (error.status ===403) {
            this.mensajeError.set(mensajeApi || 'La cuenta está bloqueada o no está activa.');
          } else if (error.status === 0) {
            this.mensajeError.set('No se puede conectar con el servidor.');
          } else {
            this.mensajeError.set(mensajeApi || 'No se ha podido iniciar sesión. Inténtalo de nuevo más tarde.'

            );
          }
        }
      });
  }
}
