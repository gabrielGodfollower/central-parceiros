import { NOME_LOJA, type LojaId } from '@central/contratos';
import { detectarLoja, lerUrl } from '@central/nucleo';
import { CheckCircle2, CircleAlert } from 'lucide-react';

/** Campo do link do produto. Reconhece a loja na hora (a leitura de preço e foto entra na etapa 5). */
export function LerLink(props: { valor: string; aoMudar: (v: string) => void }) {
  const texto = props.valor;
  const lida = texto.trim() ? lerUrl(texto) : null;
  const loja: LojaId | null = lida?.ok ? detectarLoja(texto) : null;

  return (
    <section className="painel">
      <label className="campo-rotulo" htmlFor="link-produto">
        Link do produto
      </label>
      <div className="linha-url">
        <input
          id="link-produto"
          type="url"
          placeholder="Cole o link da Shopee, Amazon, Mercado Livre ou Magalu"
          spellCheck={false}
          value={texto}
          onChange={(e) => props.aoMudar(e.target.value)}
        />
        <button type="button" className="principal" disabled title="A leitura do produto chega na Etapa 5">
          Ler produto
        </button>
      </div>
      {lida && (
        <p className={`resultado ${loja ? 'ok' : 'aviso'}`} role="status">
          {loja ? <CheckCircle2 size={15} aria-hidden /> : <CircleAlert size={15} aria-hidden />}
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
