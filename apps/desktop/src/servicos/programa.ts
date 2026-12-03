import { invoke, isTauri } from '@tauri-apps/api/core';

export type InfoPrograma = { versao: string; sistema: string };

/** Pergunta ao lado Rust a versão e o sistema. Fora do programa (navegador, testes) devolve null. */
export async function lerInfoPrograma(): Promise<InfoPrograma | null> {
  if (!isTauri()) return null;
  return invoke<InfoPrograma>('info_programa');
}
