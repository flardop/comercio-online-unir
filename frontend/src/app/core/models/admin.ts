export interface EstadisticasAdmin {
  publishedArticles: number;
  activeUsers: number;
  handledReports: number;
  soldArticles: number;
}

export interface UsuarioAdmin {
  id: number;
  email: string;
  username: string;
  name: string;
  city: string | null;
  status: 'activo' | 'bloqueado' | 'pendiente_verificacion' | 'eliminado';
  role: 'user' | 'moderator' | 'admin';
}

export interface RolAdmin {
  id: number;
  name: string;
  description: string | null;
  userCount: number;
}

export interface CategoriaAdmin {
  id: number;
  name: string;
  slug: string;
  isActive: boolean;
  articleCount: number;
}
