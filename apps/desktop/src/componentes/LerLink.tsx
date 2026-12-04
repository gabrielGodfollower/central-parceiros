import { NOME_LOJA, type LojaId } from '@central/contratos';
import { ADAPTADORES, linkComoEsta } from '@central/lojas';
import { detectarLoja, ehEncurtador, lerUrl } from '@central/nucleo';
import { CheckCircle2, CircleAlert, LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Leitura } from '../servicos/gerarLink.ts';

/**
 * Campo do link do produto. Reconhece a loja enquanto a pessoa cola; "Ler produto" abre link encurtado,
 * limpa o afiliado de outra pessoa e mostra o código do produto. Os campos do produto vêm em `children`.
 */
export function LerLink(props: {
  valor: string;
  aoMudar: (v: string) => void;
  aoLer: () => void;
  lendo: boolean;
  leitura: Leitura | null;
  children?: ReactNode;
}) {
  const texto = props.valor;
  const lida = texto.trim() ? lerUrl(texto) : null;
  const loja: LojaId | null = lida?.ok ? detectarLoja(texto) : null;
  const podeLer = !!lida?.ok && (!!loja || ehEncurtador(texto)) && !props.lendo;
  const r = props.leitura;
  // Shein: o link do painel vai como está (não há link limpo para mostrar).
  const colado = r?.ok && ADAPTADORES[r.loja].soLinkColado ? linkComoEsta(r.colado, r.loja) : null;

  return (
    <section className="painel">
      <form
        className="pilha-compacta"
        onSubmit={(e) => {
          e.preventDefault();
          if (podeLer) props.aoLer();
        }}
      >
        <label className="campo-rotulo" htmlFor="link-produto">
          Link do produto
        </label>
        <div className="linha-url">
          <input
            id="link-produto"
            type="url"
            placeholder="Cole o link da Shopee, Amazon, Mercado Livre, Magalu ou Shein"
            spellCheck={false}
            value={texto}
            onChange={(e) => props.aoMudar(e.target.value)}
          />
          <button type="submit" className="principal" disabled={!podeLer}>
            {props.lendo ? 'Lendo…' : 'Ler produto'}
          </button>
        </div>
        {props.lendo ? (
          <p className="resultado" role="status">
            <LoaderCircle size={15} aria-hidden className="girando" />
            Abrindo o link…
          </p>
        ) : r ? (
          r.ok ? (
            <p className="resultado ok" role="status">
              <CheckCircle2 size={15} aria-hidden />
              {NOME_LOJA[r.loja]}
              {r.produto ? ` · produto ${r.produto}` : colado ? '' : ' · código do produto não encontrado'}
              {colado ? ' · o link colado vai como está' : ' · link limpo, sem afiliado de ninguém'}
            </p>
          ) : (
            <p className="resultado erro" role="status">
              <CircleAlert size={15} aria-hidden />
              {r.mensagem}
            </p>
          )
        ) : (
          lida && (
            <p className={`resultado ${loja ? 'ok' : 'aviso'}`} role="status">
              {loja ? <CheckCircle2 size={15} aria-hidden /> : <CircleAlert size={15} aria-hidden />}
              {!lida.ok ? 'Isso não parece um link.' : loja ? `Loja reconhecida: ${NOME_LOJA[loja]}` : 'Loja ainda não atendida.'}
            </p>
          )
        )}
        {r?.ok && <small className="url-limpa">{colado ?? r.url.toString()}</small>}
      </form>
      {props.children}
    </section>
  );
}
