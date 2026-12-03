// Com o arrastar do Tauri desligado (para a foto chegar na Nova oferta), um arquivo solto em qualquer
// outro lugar faria a janela abrir o arquivo no lugar do programa. Aqui o solto fora da área certa não faz nada.

function temArquivo(e: DragEvent): boolean {
  return !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
}

export function naoAbrirArquivoArrastado(alvo: Window = window): () => void {
  const sobre = (e: DragEvent) => {
    if (!temArquivo(e) || e.defaultPrevented) return; // a Nova oferta já aceitou: deixa
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
  };
  const soltar = (e: DragEvent) => {
    if (temArquivo(e)) e.preventDefault();
  };
  alvo.addEventListener('dragover', sobre);
  alvo.addEventListener('drop', soltar);
  return () => {
    alvo.removeEventListener('dragover', sobre);
    alvo.removeEventListener('drop', soltar);
  };
}
