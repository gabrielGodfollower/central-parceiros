// Onde a sessão do login fica guardada.
// No programa: Cofre do Windows (comandos cofre_* do lado Rust). Fora dele (pnpm dev no navegador):
// sessionStorage, que some ao fechar a aba.

import { invoke, isTauri } from '@tauri-apps/api/core';

export interface ArmazemSessao {
  getItem(chave: string): Promise<string | null>;
  setItem(chave: string, valor: string): Promise<void>;
  removeItem(chave: string): Promise<void>;
}

export const cofreDoWindows: ArmazemSessao = {
  getItem: (chave) => invoke<string | null>('cofre_ler', { chave }),
  setItem: (chave, valor) => invoke<void>('cofre_gravar', { chave, valor }),
  removeItem: (chave) => invoke<void>('cofre_apagar', { chave }),
};

export const armazemDoNavegador: ArmazemSessao = {
  getItem: async (chave) => sessionStorage.getItem(chave),
  setItem: async (chave, valor) => sessionStorage.setItem(chave, valor),
  removeItem: async (chave) => sessionStorage.removeItem(chave),
};

export function armazemDaSessao(): ArmazemSessao {
  return isTauri() ? cofreDoWindows : armazemDoNavegador;
}
