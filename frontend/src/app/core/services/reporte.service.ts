import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';

export interface RespuestaReporte {
  report: {
    id: number;
    articleId: number;
    status: string;
  };
}

@Injectable({
  providedIn: 'root',
})
export class ReporteService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly apiUrl = '/api/reports';

  // Envia un reporte de un articulo al backend.
  async crear(targetId: number, reason: string): Promise<RespuestaReporte> {
    const motivo = reason.trim();

    if (!motivo || motivo.length > 500) {
      throw new Error('El motivo debe tener entre 1 y 500 caracteres.');
    }

    return firstValueFrom(
      this.http.post<RespuestaReporte>(
        this.apiUrl,
        {
          targetId,
          reason: motivo,
        },
        {
          headers: this.auth.cabecerasAutorizacion(),
        },
      ),
    );
  }
}
