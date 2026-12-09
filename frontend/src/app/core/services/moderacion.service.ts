import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { DecisionModeracion, ReportePendiente } from '../models/moderation';

@Injectable({ providedIn: 'root' })
export class ModeracionService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly apiUrl = '/api/moderation';

  async pendientes(): Promise<ReportePendiente[]> {
    const respuesta = await firstValueFrom(
      this.http.get<{ data: ReportePendiente[] }>(`${this.apiUrl}/reports`, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.data;
  }

  async detalle(id: number): Promise<ReportePendiente> {
    const respuesta = await firstValueFrom(
      this.http.get<{ report: ReportePendiente }>(`${this.apiUrl}/reports/${id}`, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.report;
  }

  async resolver(id: number, action: 'mantener' | 'retirar'): Promise<void> {
    await firstValueFrom(
      this.http.post(`${this.apiUrl}/reports/${id}/resolve`, { action }, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
  }

  async historial(): Promise<DecisionModeracion[]> {
    const respuesta = await firstValueFrom(
      this.http.get<{ data: DecisionModeracion[] }>(`${this.apiUrl}/history`, {
        headers: this.auth.cabecerasAutorizacion(),
      }),
    );
    return respuesta.data;
  }
}
