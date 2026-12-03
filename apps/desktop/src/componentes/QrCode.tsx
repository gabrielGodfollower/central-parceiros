import { encode } from 'uqr';
import { useMemo } from 'react';

/**
 * Caminho SVG dos quadradinhos escuros do QR code (um "h1v1h-1z" por módulo, linhas seguidas viram um retângulo só).
 * A borda (zona de silêncio) entra na conta: o fundo branco já fica com o espaço que a câmera precisa.
 */
export function caminhoQr(texto: string, borda = 3): { tamanho: number; d: string } {
  const qr = encode(texto, { ecc: 'M', border: borda });
  let d = '';
  qr.data.forEach((linha, y) => {
    let x = 0;
    while (x < linha.length) {
      if (!linha[x]) {
        x++;
        continue;
      }
      const inicio = x;
      while (x < linha.length && linha[x]) x++;
      d += `M${inicio} ${y}h${x - inicio}v1h${inicio - x}z`;
    }
  });
  return { tamanho: qr.size, d };
}

/** QR code sempre preto no branco (no tema escuro também): é o que toda câmera lê. */
export function QrCode(props: { texto: string; rotulo: string; tamanhoPx?: number }) {
  const { tamanho, d } = useMemo(() => caminhoQr(props.texto), [props.texto]);
  const px = props.tamanhoPx ?? 224;
  return (
    <svg
      className="qr-code"
      role="img"
      aria-label={props.rotulo}
      width={px}
      height={px}
      viewBox={`0 0 ${tamanho} ${tamanho}`}
      shapeRendering="crispEdges"
    >
      <rect width={tamanho} height={tamanho} fill="#ffffff" />
      <path d={d} fill="#000000" />
    </svg>
  );
}
