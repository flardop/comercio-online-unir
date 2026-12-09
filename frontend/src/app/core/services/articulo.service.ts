import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { Article, ArticleFilter, ArticleInput, ArticlePage } from '../models/article';

@Injectable({ providedIn: 'root' })
export class ArticuloService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly apiUrl = '/api/articles';

  /** GET /api/articles: devuelve los artículos y los datos de paginación. */
  async listar(filtro: ArticleFilter = {}): Promise<ArticlePage> {
    // Solo se envían los filtros que tienen valor.
    const params: Record<string, string | number> = {};
    for (const [clave, valor] of Object.entries(filtro)) {
      if (valor !== undefined && valor !== '') {
        params[clave] = valor;
      }
    }
    return firstValueFrom(this.http.get<ArticlePage>(this.apiUrl, { params }));
  }

  /** GET /api/articles/{id}: la API responde { article }. */
  async obtener(id: number): Promise<Article> {
    const respuesta = await firstValueFrom(this.http.get<{ article: Article }>(`${this.apiUrl}/${id}`));
    return respuesta.article;
  }

  /**
   * Un artículo mío. GET /api/articles/{id} solo devuelve los publicados, así que
   * se busca dentro de mis artículos, que incluye también los borradores.
   */
  async obtenerMio(id: number): Promise<Article> {
    const mios = await this.listarMios();
    const articulo = mios.find((a) => a.id === id);
    if (!articulo) {
      throw new Error('Artículo no encontrado.');
    }
    return articulo;
  }

  /** GET /api/articles/mine: los artículos del usuario en cualquiera de sus estados. */
  async listarMios(): Promise<Article[]> {
    const headers = this.auth.cabecerasAutorizacion();
    // 100 es el máximo que admite la API en una sola página.
    const params = { pageSize: 100 };
    const respuesta = await firstValueFrom(this.http.get<ArticlePage>(`${this.apiUrl}/mine`, { headers, params }));
    return respuesta.data;
  }

  /** POST /api/articles: la API espera un formulario (multipart), no JSON. La foto es opcional. */
  async crear(datos: ArticleInput, foto: File | null = null): Promise<void> {
    const headers = this.auth.cabecerasAutorizacion();
    await firstValueFrom(this.http.post(this.apiUrl, this.aFormulario(datos, foto), { headers }));
  }

  /** PATCH /api/articles/{id}: también como formulario. */
  async editar(id: number, datos: ArticleInput, foto: File | null = null): Promise<void> {
    const headers = this.auth.cabecerasAutorizacion();
    await firstValueFrom(this.http.patch(`${this.apiUrl}/${id}`, this.aFormulario(datos, foto), { headers }));
  }

  private aFormulario(datos: ArticleInput, foto: File | null): FormData {
    const formulario = new FormData();
    for (const [clave, valor] of Object.entries(datos)) {
      formulario.append(clave, String(valor));
    }
    // La API guarda una sola imagen, en el campo "images".
    if (foto) {
      formulario.append('images', foto);
    }
    return formulario;
  }

  /**
   * Artículos publicados de un vendedor, en el orden que devuelve la API (los más recientes primero).
   * 100 es el máximo que admite la API en una sola página.
   */
  async listarPorVendedor(ownerId: number): Promise<Article[]> {
    const params = { ownerId, sort: 'recent', pageSize: 100 };
    const respuesta = await firstValueFrom(this.http.get<ArticlePage>(this.apiUrl, { params }));
    return respuesta.data;
  }
}
