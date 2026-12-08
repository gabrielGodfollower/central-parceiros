import { BarChart3, FileText, LayoutGrid, PlusSquare, Settings2, Share2, Smartphone, Tag, type LucideIcon } from 'lucide-react';

export type Pagina = 'dashboard' | 'nova' | 'fila' | 'ofertas' | 'canais' | 'publicacoes' | 'relatorios' | 'configuracoes';

export const PAGINAS: { id: Pagina; nome: string; Icone: LucideIcon }[] = [
  { id: 'dashboard', nome: 'Dashboard', Icone: LayoutGrid },
  { id: 'nova', nome: 'Nova oferta', Icone: PlusSquare },
  { id: 'fila', nome: 'Fila do celular', Icone: Smartphone },
  { id: 'ofertas', nome: 'Ofertas', Icone: Tag },
  { id: 'canais', nome: 'Canais', Icone: Share2 },
  { id: 'publicacoes', nome: 'Publicações', Icone: FileText },
  { id: 'relatorios', nome: 'Relatórios', Icone: BarChart3 },
  { id: 'configuracoes', nome: 'Configurações', Icone: Settings2 },
];

export const NOME_PAGINA = Object.fromEntries(PAGINAS.map((p) => [p.id, p.nome])) as Record<Pagina, string>;
