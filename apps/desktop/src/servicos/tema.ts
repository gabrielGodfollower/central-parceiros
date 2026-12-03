// Tema claro/escuro. "sistema" segue o Windows. A escolha fica salva só neste PC.

export type Tema = 'sistema' | 'claro' | 'escuro';
const CHAVE = 'central.tema';

export function temaSalvo(): Tema {
  try {
    const t = localStorage.getItem(CHAVE);
    if (t === 'claro' || t === 'escuro' || t === 'sistema') return t;
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return 'sistema';
}

export function aplicarTema(tema: Tema): void {
  const raiz = document.documentElement;
  if (tema === 'sistema') delete raiz.dataset.tema;
  else raiz.dataset.tema = tema;
  try {
    localStorage.setItem(CHAVE, tema);
  } catch {
    /* ignora: o tema só não fica salvo */
  }
}

export function aplicarTemaSalvo(): void {
  aplicarTema(temaSalvo());
}
