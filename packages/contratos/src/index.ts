// Tipos compartilhados entre o programa (apps/desktop), o redirecionador (apps/redirecionador)
// e os pacotes. Só tipos e constantes: nada aqui faz rede nem lê arquivo.

/** Lojas atendidas no MVP. Loja nova entra aqui e ganha um adaptador em packages/lojas. */
export const LOJAS = ['shopee', 'amazon', 'mercadolivre', 'magalu', 'shein'] as const;
export type LojaId = (typeof LOJAS)[number];

/** Canais de divulgação do MVP (decisão de 02/12/2026: sem Discord). */
export const CANAIS = ['telegram', 'whatsapp', 'stories'] as const;
export type CanalTipo = (typeof CANAIS)[number];

/** Nome para mostrar na tela. */
export const NOME_LOJA: Record<LojaId, string> = {
  shopee: 'Shopee',
  amazon: 'Amazon',
  mercadolivre: 'Mercado Livre',
  magalu: 'Magalu',
  shein: 'Shein',
};

/** Nome com a preposição certa ("da Amazon", "do Mercado Livre"), para frases. */
export const DA_LOJA: Record<LojaId, string> = {
  shopee: 'da Shopee',
  amazon: 'da Amazon',
  mercadolivre: 'do Mercado Livre',
  magalu: 'do Magalu',
  shein: 'da Shein',
};

export const NOME_CANAL: Record<CanalTipo, string> = {
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  stories: 'Stories do Instagram',
};

/** Código do link curto (ex.: f7k2-st). Mesma regra do banco (check em public.links). */
export const REGRA_SLUG = /^[a-z0-9][a-z0-9-]{2,40}$/;

/** Códigos que o redirecionador usa como rota própria; nenhum link pode usar. */
export const SLUGS_RESERVADOS = ['saude'] as const;

/** Classificação do clique (enum public.tipo_clique). Só "valido" entra nos totais do dashboard. */
export const TIPOS_CLIQUE = ['valido', 'previa', 'robo'] as const;
export type TipoClique = (typeof TIPOS_CLIQUE)[number];

export const APARELHOS = ['celular', 'computador', 'tablet'] as const;
export type Aparelho = (typeof APARELHOS)[number];
