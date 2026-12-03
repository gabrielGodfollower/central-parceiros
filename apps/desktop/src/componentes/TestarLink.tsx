import { NOME_LOJA } from '@central/contratos';
import { detectarLoja, lerUrl } from '@central/nucleo';
import { CheckCircle2, CircleAlert, Link2 } from 'lucide-react';
import { useState } from 'react';

/** Confere se o programa reconhece a loja de um link. Usa o mesmo núcleo das próximas etapas. */
export function TestarLink() {
  const [texto, setTexto] = useState('');
  const lida = texto.trim() ? lerUrl(texto) : null;
  const loja = lida?.ok ? detectarLoja(texto) : null;

  return (
    <section className="cartao">
      <h2>
        <Link2 size={18} aria-hidden /> Reconhecer loja do link
      </h2>
      <p className="apoio">Cole um link da Shopee, Amazon, Mercado Livre ou Magalu.</p>
      <input
        className="campo"
        type="url"
        placeholder="https://..."
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        aria-label="Link do produto"
      />
      {lida && (
        <p className={`resultado ${loja ? 'ok' : 'aviso'}`} role="status">
          {loja ? <CheckCircle2 size={16} aria-hidden /> : <CircleAlert size={16} aria-hidden />}
          {!lida.ok
            ? 'Isso não parece um link.'
            : loja
              ? `Loja reconhecida: ${NOME_LOJA[loja]}`
              : 'Loja ainda não atendida.'}
        </p>
      )}
    </section>
  );
}
