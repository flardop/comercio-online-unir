import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { MensajeVista } from '../../shared/conversacion/conversacion';

interface MensajeApi {
  id: number;
  senderId: number | null;
  senderName: string;
  content: string;
  createdAt: string;
}

interface RespuestaMensajes {
  data: MensajeApi[];
}

interface RespuestaEnvio {
  message: MensajeApi;
}

@Injectable({
  providedIn: 'root',
})
export class MensajeriaService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly apiUrl = '/api/articles';

  // Convierte los campos de la API al formato del componente Conversacion.
  private aMensajeVista(mensaje: MensajeApi): MensajeVista {
    return {
      id: mensaje.id,
      remitenteId: mensaje.senderId ?? -1,
      contenido: mensaje.content,
      creadoEn: mensaje.createdAt,
    };
  }

  // Recupera los mensajes de una conversacion.
  async listar(articleId: number, buyerId?: number): Promise<MensajeVista[]> {
    const params = buyerId === undefined
      ? new HttpParams()
      : new HttpParams().set('buyerId', String(buyerId));

    const respuesta = await firstValueFrom(
      this.http.get<RespuestaMensajes>(
        `${this.apiUrl}/${articleId}/messages`,
        {
          headers: this.auth.cabecerasAutorizacion(),
          params,
        },
      ),
    );

    return respuesta.data.map((mensaje) => this.aMensajeVista(mensaje));
  }

  // Envia un mensaje y devuelve el mensaje guardado.
  async enviar(
    articleId: number,
    content: string,
    buyerId?: number,
  ): Promise<MensajeVista> {
    const contenido = content.trim();

    if (!contenido || contenido.length > 2000) {
      throw new Error('El mensaje debe tener entre 1 y 2000 caracteres.');
    }

    const params = buyerId === undefined
      ? new HttpParams()
      : new HttpParams().set('buyerId', String(buyerId));

    const respuesta = await firstValueFrom(
      this.http.post<RespuestaEnvio>(
        `${this.apiUrl}/${articleId}/messages`,
        { content: contenido },
        {
          headers: this.auth.cabecerasAutorizacion(),
          params,
        },
      ),
    );

    return this.aMensajeVista(respuesta.message);
  }
}