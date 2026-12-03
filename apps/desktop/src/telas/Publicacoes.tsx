import type { CanalTipo } from '@central/contratos';
import { useMemo, useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';
import { Carregando, DIAS_CARREGADOS, NOME_ABA_CANAL, SeloSituacao, useDadosPerfil } from '../componentes/Numeros.tsx';
import type { Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import { CANAIS_ORDEM, dataCurta, montarPainel, numero } from '../servicos/painel.ts';

export function Publicacoes(props: { perfil: Perfil | undefined; servicos: Servicos; irParaNovaOferta: () => void }) {
  const [canal, setCanal] = useState<CanalTipo | 'todos'>('todos');
  const { dados, erro, recarregar } = useDadosPerfil(props.perfil, props.servicos);
  const todas = useMemo(() => (dados ? montarPainel(dados, DIAS_CARREGADOS, new Date()).publicacoes : null), [dados]);
  const lista = todas?.filter((p) => canal === 'todos' || p.canal === canal) ?? null;

  return (
    <div className="pilha">
      <Cabecalho titulo="Publicações">
        <select aria-label="Canal" value={canal} onChange={(e) => setCanal(e.target.value as CanalTipo | 'todos')}>
          <option value="todos">Todos os canais</option>
          {CANAIS_ORDEM.map((c) => (
            <option key={c} value={c}>
              {NOME_ABA_CANAL[c]}
            </option>
          ))}
        </select>
      </Cabecalho>
      <section className="painel lista">
        {!lista ? (
          <Carregando erro={erro} recarregar={recarregar} />
        ) : lista.length === 0 ? (
          <EstadoVazio
            titulo="Nada publicado ainda"
            acao={
              <button type="button" className="link" onClick={props.irParaNovaOferta}>
                Criar uma oferta
              </button>
            }
          >
            Cada envio aparece aqui quando você marca onde publicou: “Já publiquei no Instagram” ou “Marcar grupos onde enviei”.
          </EstadoVazio>
        ) : (
          <>
            <div className="tabela-cabeca publicacao-linha" aria-hidden>
              <span>Quando</span>
              <span>Oferta e destino</span>
              <span>Situação</span>
              <span>Cliques do link</span>
            </div>
            {lista.map((p) => (
              <div className="item-lista publicacao-linha" key={p.id}>
                <small className="apoio">{dataCurta(p.publicadoEm ?? p.criadoEm)}</small>
                <div>
                  <h3>{p.oferta}</h3>
                  <small>
                    {NOME_ABA_CANAL[p.canal]} · {p.destino}
                    {p.slug && <> · /{p.slug}</>}
                  </small>
                  {p.erro && <small className="resultado erro">{p.erro}</small>}
                </div>
                <SeloSituacao situacao={p.situacao} />
                <span className="numero-celula">{p.slug ? numero(p.cliquesDoLink) : <small className="apoio">Link direto</small>}</span>
              </div>
            ))}
          </>
        )}
      </section>
      <p className="nota">“Envio confirmado” é o que você marcou como enviado. Os cliques são do link curto usado naquela publicação.</p>
    </div>
  );
}
