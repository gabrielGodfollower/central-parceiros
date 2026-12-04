import { NOME_LOJA } from '@central/contratos';
import { textoLojasDiretas } from '@central/lojas';
import { useMemo, useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';
import type { Pagina } from '../componentes/navegacao.ts';
import { BarrasHorizontais, BarrasPorDia, Carregando, NOME_ABA_CANAL, SeletorPeriodo, SeloSituacao, useDadosPerfil } from '../componentes/Numeros.tsx';
import type { Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import { dataCurta, montarPainel, numero } from '../servicos/painel.ts';

/** Números do perfil: cliques medidos pelos links curtos (sem prévias e robôs) e publicações confirmadas. */
export function Dashboard(props: { perfil: Perfil | undefined; servicos: Servicos; irPara: (p: Pagina) => void }) {
  const [periodo, setPeriodo] = useState(7);
  const { dados, erro, recarregar } = useDadosPerfil(props.perfil, props.servicos);
  const painel = useMemo(() => (dados ? montarPainel(dados, periodo, new Date()) : null), [dados, periodo]);
  // O gráfico mostra pelo menos 7 dias: "Hoje" sozinho viraria uma barra só.
  const grafico = useMemo(() => (dados ? montarPainel(dados, Math.max(periodo, 7), new Date()).porDia : []), [dados, periodo]);

  const metricas = [
    { nome: 'Ofertas criadas', valor: painel?.resumo.ofertas },
    { nome: 'Cliques medidos', valor: painel?.resumo.cliques },
    { nome: 'Publicações', valor: painel?.resumo.publicacoes },
    { nome: 'Canais conectados', valor: painel?.resumo.canais },
  ];
  const topo = painel?.ofertas.filter((o) => o.cliquesPeriodo > 0).sort((a, b) => b.cliquesPeriodo - a.cliquesPeriodo).slice(0, 4) ?? [];

  return (
    <div className="pilha">
      <Cabecalho titulo="Dashboard">
        <SeletorPeriodo valor={periodo} aoMudar={setPeriodo} />
      </Cabecalho>
      <section className="cartao metricas" aria-label="Resumo">
        {metricas.map((m) => (
          <div className="metrica" key={m.nome}>
            <span>{m.nome}</span>
            <strong>{m.valor === undefined ? '—' : numero(m.valor)}</strong>
          </div>
        ))}
      </section>
      {!painel ? (
        <section className="painel">
          <Carregando erro={erro} recarregar={recarregar} />
        </section>
      ) : (
        <>
          <div className="analise">
            <section className="painel">
              <h2>Cliques por dia</h2>
              {grafico.some((p) => p.cliques > 0) ? (
                <BarrasPorDia pontos={grafico} rotulo={`Cliques por dia nos últimos ${grafico.length} dias`} />
              ) : (
                <EstadoVazio titulo="Ainda sem cliques">O gráfico aparece quando os links curtos começarem a ser usados.</EstadoVazio>
              )}
            </section>
            <section className="painel">
              <h2>Cliques por canal</h2>
              <BarrasHorizontais
                itens={painel.porCanal.map((c) => ({ nome: NOME_ABA_CANAL[c.canal], valor: c.cliques }))}
                vazio="Cada canal ganha a sua barra com o primeiro clique."
              />
              {topo.length > 0 && (
                <>
                  <h3 className="subtitulo">Ofertas com mais cliques</h3>
                  <ol className="ranking">
                    {topo.map((o) => (
                      <li key={o.id}>
                        <span>{o.nome}</span>
                        <strong>{numero(o.cliquesPeriodo)}</strong>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </section>
          </div>
          <section className="painel lista">
            <div className="cabeca">
              <h2>Publicações recentes</h2>
              {painel.publicacoes.length > 0 && (
                <button type="button" className="link" onClick={() => props.irPara('publicacoes')}>
                  Ver todas
                </button>
              )}
            </div>
            {painel.publicacoes.length === 0 ? (
              <EstadoVazio
                titulo="Nenhuma publicação ainda"
                acao={
                  <button type="button" className="link" onClick={() => props.irPara('nova')}>
                    Criar a primeira oferta
                  </button>
                }
              />
            ) : (
              painel.publicacoes.slice(0, 5).map((p) => (
                <div className="item-lista" key={p.id}>
                  <div>
                    <h3>{p.oferta}</h3>
                    <small>
                      {NOME_ABA_CANAL[p.canal]} · {p.destino} · {dataCurta(p.publicadoEm ?? p.criadoEm)}
                    </small>
                  </div>
                  <SeloSituacao situacao={p.situacao} />
                </div>
              ))
            )}
          </section>
        </>
      )}
      <p className="nota">
        Cliques são medidos pelos links curtos, sem contar as prévias automáticas do WhatsApp e do Telegram nem robôs. Links diretos{' '}
        {textoLojasDiretas()} não passam pelo contador: os números deles ficam no relatório da própria loja. Vendas e comissão vêm dos relatórios de
        cada loja.
      </p>
    </div>
  );
}
