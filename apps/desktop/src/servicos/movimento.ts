// "Movimento reduzido": desliga as animações do programa. A preferência do Windows também vale (via CSS).

const CHAVE = 'central.movimentoReduzido';

export function movimentoReduzidoSalvo(): boolean {
  try {
    return localStorage.getItem(CHAVE) === 'sim';
  } catch {
    return false;
  }
}

export function aplicarMovimentoReduzido(ligado: boolean): void {
  if (ligado) document.documentElement.dataset.movimento = 'reduzido';
  else delete document.documentElement.dataset.movimento;
  try {
    localStorage.setItem(CHAVE, ligado ? 'sim' : 'nao');
  } catch {
    /* só não fica salvo */
  }
}
