import { afterEach, describe, expect, it } from 'vitest';
import { naoAbrirArquivoArrastado } from './arrastar.ts';

function evento(tipo: 'dragover' | 'drop', tipos: string[]) {
  const e = new Event(tipo, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'dataTransfer', { value: { types: tipos, dropEffect: 'copy' } });
  return e as DragEvent;
}

let desfazer = () => {};
afterEach(() => desfazer());

describe('arquivo arrastado para fora da área da foto', () => {
  it('não abre o arquivo no lugar do programa', () => {
    desfazer = naoAbrirArquivoArrastado();
    const solto = evento('drop', ['Files']);
    document.body.dispatchEvent(solto);
    expect(solto.defaultPrevented).toBe(true);
    const sobre = evento('dragover', ['Files']);
    document.body.dispatchEvent(sobre);
    expect(sobre.defaultPrevented).toBe(true);
    expect(sobre.dataTransfer!.dropEffect).toBe('none');
  });

  it('texto arrastado entre campos continua normal', () => {
    desfazer = naoAbrirArquivoArrastado();
    const solto = evento('drop', ['text/plain']);
    document.body.dispatchEvent(solto);
    expect(solto.defaultPrevented).toBe(false);
  });
});
