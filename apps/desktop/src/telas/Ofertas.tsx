import { DA_LOJA, NOME_LOJA } from '@central/contratos';
import { useMemo } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';
import { Carregando, ChipsCanais, DIAS_CARREGADOS, useDadosPerfil } from '../componentes/Numeros.tsx';
import type { Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import { dataCurta, montarPainel, numero, reais } from '../servicos/painel.ts';

export function Ofertas(props: { perfil: Perfil | undefined; servicos: Servicos; irParaNovaOferta: () => void }) {
  const { dados, erro, recarregar } = useDadosPerfil(props.perfil, props.servicos);
  const ofertas = useMemo(() => (dados ? montarPainel(dados, DIAS_CARREGADOS, new Date()).ofertas : null), [dados]);

  return (
    <div className="pilha">
      <Cabecalho titulo="Ofertas">
        <button type="button" className="principal" onClick={props.irParaNovaOferta}>
          Nova oferta
        </button>
      </Cabecalho>
      <section className="painel lista">
        {!ofertas ? (
          <Carregando erro={erro} recarregar={recarregar} />
        ) : ofertas.length === 0 ? (
          <EstadoVazio titulo="Nenhuma oferta salva">
            As ofertas criadas em Nova oferta ficam aqui, com preço, os canais onde saíram e os cliques de cada uma.
          </EstadoVazio>
        ) : (
          <>
            <div className="tabela-cabeca oferta-linha" aria-hidden>
              <span>Oferta</span>
              <span>Canais</span>
              <span>Cliques (30 dias)</span>
              <span>Última publicação</span>
            </div>
            {ofertas.map((o) => (
              <div className="item-lista oferta-linha" key={o.id}>
                <div>
                  <h3>{o.nome}</h3>
                  <small>
                    {NOME_LOJA[o.loja]} · {reais(o.preco)}
                    {o.precoAnterior && o.preco !== null && o.precoAnterior > o.preco && (
                      <>
                        {' '}
                        <s>{reais(o.precoAnterior)}</s>
                      </>
                    )}
                    {o.cupom && <> · cupom {o.cupom}</>}
                  </small>
                </div>
                <ChipsCanais canais={o.canais} />
                <span className="numero-celula">
                  {o.medicaoPropria ? numero(o.cliques) : <small className="apoio">No relatório {DA_LOJA[o.loja]}</small>}
                </span>
                <small className="apoio">{o.ultimaPublicacao ? dataCurta(o.ultimaPublicacao) : 'Ainda não saiu'}</small>
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
