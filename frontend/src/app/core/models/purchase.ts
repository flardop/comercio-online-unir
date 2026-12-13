import { Article } from './article';

/** Un artículo que compré y la nota que le puse (null si todavía no lo he valorado). */
export interface Purchase {
  article: Article;
  rating: number | null;
}
