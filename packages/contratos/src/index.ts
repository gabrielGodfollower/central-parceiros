// Tipos compartilhados entre o programa (apps/desktop), o redirecionador (apps/redirecionador)
// e os pacotes. Só tipos e constantes: nada aqui faz rede nem lê arquivo.

/** Lojas atendidas no MVP. Loja nova entra aqui e ganha um adaptador em packages/lojas. */
export const LOJAS = ['shopee', 'amazon', 'mercadolivre', 'magalu'] as const;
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
};

export const NOME_CANAL: Record<CanalTipo, string> = {
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  stories: 'Stories do Instagram',
};
