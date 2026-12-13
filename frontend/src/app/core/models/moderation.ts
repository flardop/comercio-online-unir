export type ModerationAction = 'mantener' | 'retirar';

export interface ReportePendiente {
  id: number;
  articleId: number;
  title: string;
  description: string;
  price: number;
  city: string;
  condition: string;
  status: string;
  reason: string;
  reporterName: string;
  createdAt: string;
}

export interface DecisionModeracion {
  id: number;
  articleId: number;
  title: string;
  action: ModerationAction;
  note: string | null;
  moderatorName: string;
  createdAt: string;
}
