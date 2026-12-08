// Fila do celular: ofertas preparadas no PC para postar depois pelo celular (à noite, por exemplo).
// Cada oferta guarda só o que a página do celular precisa: o código da arte já enviada para a pasta
// temporária, o nome e os textos do WhatsApp e do Telegram (com os links já gerados).
// A lista fica neste computador (localStorage do programa). A arte vale 24 horas na nuvem: depois
// disso a oferta sai da fila sozinha.

import type { LojaId } from '@central/contratos';
import { MAXIMO_FILA, type OfertaDaFila } from './celular.ts';

export const CHAVE_FILA = 'vitrine.fila-celular';

export interface ItemDaFila extends OfertaDaFila {
  id: string;
  loja: LojaId;
  perfilId: string;
  criadoEm: string;
  /** Quando a arte some da nuvem (24 h depois de enviada). */
  expiraEm: string;
}

/** O pedaço do localStorage que a fila usa (os testes passam um de mentira). */
export interface Gaveta {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
}

/** Oferta que vence em menos de 1 hora já não entra na lista mandada ao celular. */
export const FOLGA_FILA_MS = 60 * 60 * 1000;

export function criarFila(gaveta: () => Gaveta | null, agora: () => Date = () => new Date()) {
  function ler(): ItemDaFila[] {
    try {
      const bruto = gaveta()?.getItem(CHAVE_FILA);
      const lista = bruto ? (JSON.parse(bruto) as unknown) : [];
      return Array.isArray(lista) ? (lista as ItemDaFila[]).filter((i) => i && typeof i.id === 'string' && typeof i.imagem === 'string') : [];
    } catch {
      return [];
    }
  }

  function gravar(lista: ItemDaFila[]) {
    gaveta()?.setItem(CHAVE_FILA, JSON.stringify(lista));
  }

  function validos(lista: ItemDaFila[]): ItemDaFila[] {
    const limite = agora().getTime() + FOLGA_FILA_MS;
    return lista.filter((i) => Date.parse(i.expiraEm) > limite);
  }

  return {
    /** Ofertas do perfil ainda válidas, na ordem em que entraram. Tira as vencidas. */
    listar(perfilId: string): ItemDaFila[] {
      const todas = ler();
      const vivas = validos(todas);
      if (vivas.length !== todas.length) gravar(vivas);
      return vivas.filter((i) => i.perfilId === perfilId);
    },
    adicionar(item: Omit<ItemDaFila, 'id' | 'criadoEm'>): ItemDaFila {
      const vivas = validos(ler());
      if (vivas.filter((i) => i.perfilId === item.perfilId).length >= MAXIMO_FILA) {
        throw new Error(`A fila já tem ${MAXIMO_FILA} ofertas. Mande para o celular ou tire algumas antes.`);
      }
      const novo: ItemDaFila = { ...item, id: crypto.randomUUID(), criadoEm: agora().toISOString() };
      gravar([...vivas, novo]);
      return novo;
    },
    remover(id: string) {
      gravar(ler().filter((i) => i.id !== id));
    },
    limpar(perfilId: string) {
      gravar(ler().filter((i) => i.perfilId !== perfilId));
    },
  };
}

export type Fila = ReturnType<typeof criarFila>;

export const filaLocal: Fila = criarFila(() => (typeof localStorage === 'undefined' ? null : localStorage));
