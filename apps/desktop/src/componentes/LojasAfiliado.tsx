import { LOJAS, NOME_LOJA, type LojaId } from '@central/contratos';
import { ADAPTADORES, lojaConfigurada, normalizarDados, validarDados, type DadosLoja, type DadosPorLoja } from '@central/lojas';
import { useCallback, useEffect, useState } from 'react';
import type { Perfil } from '../servicos/autenticacao.ts';
import type { Servicos } from '../servicos/afiliados.ts';
import { Dialogo } from './Dialogo.tsx';

/** Resumo do que está cadastrado (o valor principal; nunca a senha). */
function resumo(loja: LojaId, dados: DadosLoja | undefined): string {
  // Shein: nada para preencher, o link sai do painel da loja.
  if (ADAPTADORES[loja].campos.length === 0) return `Nada para preencher. ${ADAPTADORES[loja].ondeAchar}`;
  if (!lojaConfigurada(loja, dados)) return 'Falta preencher';
  const principal = ADAPTADORES[loja].campos[0]!.chave;
  return `Pronta · ${dados?.[principal] ?? ''}`;
}

/** Configurações → Lojas e afiliados: tags e IDs de cada loja do perfil (banco) e senha da Shopee (Cofre). */
export function LojasAfiliado({ perfil, servicos }: { perfil: Perfil | undefined; servicos: Servicos }) {
  const [dados, setDados] = useState<DadosPorLoja | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [segredoShopee, setSegredoShopee] = useState(false);
  const [editando, setEditando] = useState<LojaId | null>(null);

  const carregar = useCallback(async () => {
    if (!perfil) return;
    setErro(null);
    try {
      setDados(await servicos.banco.carregarAfiliados(perfil.id));
      setSegredoShopee(await servicos.ponte.segredoExiste('shopee', perfil.id).catch(() => false));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar.');
    }
  }, [perfil, servicos]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <section className="painel lista" aria-labelledby="titulo-lojas">
      <h2 id="titulo-lojas">Lojas e afiliados{perfil?.apelido ? ` · ${perfil.apelido}` : ''}</h2>
      {!perfil ? (
        <p className="nota">Sua conta ainda não está ligada a nenhum perfil.</p>
      ) : (
        <>
          <p className="nota">
            Cada perfil tem os próprios dados de afiliado. Tags e IDs ficam no banco da parceria; a senha da API da Shopee fica só no
            Cofre do Windows deste computador.
          </p>
          {erro && (
            <p className="resultado erro" role="alert">
              {erro}
            </p>
          )}
          {LOJAS.map((loja) => {
            const pronta = lojaConfigurada(loja, dados?.[loja]) && (loja !== 'shopee' || segredoShopee);
            return (
              <div className="item-lista" key={loja}>
                <div>
                  <h3>{NOME_LOJA[loja]}</h3>
                  <small>
                    {dados === null ? 'Carregando…' : resumo(loja, dados[loja])}
                    {loja === 'shopee' && dados !== null && lojaConfigurada(loja, dados[loja]) && !segredoShopee
                      ? ' · falta a senha da API neste computador'
                      : ''}
                  </small>
                </div>
                <div className="acoes">
                  <span className={`etiqueta ${pronta ? 'ok' : ''}`}>{pronta ? 'Pronta' : 'Pendente'}</span>
                  {ADAPTADORES[loja].campos.length > 0 && (
                    <button type="button" disabled={dados === null} onClick={() => setEditando(loja)} aria-label={`Editar ${NOME_LOJA[loja]}`}>
                      Editar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </>
      )}
      {perfil && editando && (
        <EditarLoja
          loja={editando}
          perfil={perfil}
          servicos={servicos}
          inicial={dados?.[editando] ?? {}}
          temSegredo={segredoShopee}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null);
            void carregar();
          }}
        />
      )}
    </section>
  );
}

function EditarLoja(props: {
  loja: LojaId;
  perfil: Perfil;
  servicos: Servicos;
  inicial: DadosLoja;
  temSegredo: boolean;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const adaptador = ADAPTADORES[props.loja];
  const [valores, setValores] = useState<DadosLoja>(props.inicial);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [segredo, setSegredo] = useState('');
  const [temSegredo, setTemSegredo] = useState(props.temSegredo);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const { ponte, banco } = props.servicos;

  async function salvar() {
    const e = validarDados(props.loja, valores);
    setErros(e);
    if (Object.keys(e).length) return;
    setSalvando(true);
    setFalha(null);
    try {
      await banco.salvarAfiliados(props.perfil, props.loja, normalizarDados(props.loja, valores));
      if (adaptador.usaSegredo && segredo.trim()) await ponte.gravarSegredo(props.loja, props.perfil.id, segredo.trim());
      props.aoSalvar();
    } catch (err) {
      setFalha(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  }

  async function apagarSegredo() {
    try {
      await ponte.apagarSegredo(props.loja, props.perfil.id);
      setTemSegredo(false);
    } catch (err) {
      setFalha(err instanceof Error ? err.message : 'Não foi possível apagar.');
    }
  }

  return (
    <Dialogo
      aberto
      titulo={`${NOME_LOJA[props.loja]} · dados de afiliado`}
      aoFechar={props.aoFechar}
      acoes={
        <>
          <button type="button" onClick={props.aoFechar}>
            Cancelar
          </button>
          <button type="button" className="principal" disabled={salvando} onClick={() => void salvar()}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>
        </>
      }
    >
      <p className="nota">{adaptador.ondeAchar}</p>
      {adaptador.campos.map((c) => (
        <div className="campo-rotulo" key={c.chave}>
          <label htmlFor={`campo-${c.chave}`}>
            {c.rotulo}
            {!c.obrigatorio && <small> (opcional)</small>}
          </label>
          <input
            id={`campo-${c.chave}`}
            value={valores[c.chave] ?? ''}
            placeholder={c.exemplo}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!erros[c.chave]}
            aria-describedby={erros[c.chave] || c.ajuda ? `ajuda-${c.chave}` : undefined}
            onChange={(ev) => setValores((v) => ({ ...v, [c.chave]: ev.target.value }))}
          />
          {(erros[c.chave] || c.ajuda) && (
            <small id={`ajuda-${c.chave}`} className={erros[c.chave] ? 'resultado erro' : undefined}>
              {erros[c.chave] ?? c.ajuda}
            </small>
          )}
        </div>
      ))}
      {adaptador.usaSegredo && (
        <div className="campo-rotulo">
          <label htmlFor="segredo-loja">Senha da API (Secret)</label>
          {!ponte.disponivel ? (
            <small>A senha só pode ser guardada no programa instalado (Cofre do Windows).</small>
          ) : (
            <>
              <input
                id="segredo-loja"
                type="password"
                autoComplete="off"
                placeholder={temSegredo ? 'Guardada neste computador. Digite só para trocar.' : 'Cole a senha da API'}
                value={segredo}
                onChange={(ev) => setSegredo(ev.target.value)}
              />
              <small>
                Fica no Cofre do Windows deste computador e nunca vai para o banco.{' '}
                {temSegredo && (
                  <button type="button" className="link" onClick={() => void apagarSegredo()}>
                    Apagar do Cofre
                  </button>
                )}
              </small>
            </>
          )}
        </div>
      )}
      {falha && (
        <p className="resultado erro" role="alert">
          {falha}
        </p>
      )}
    </Dialogo>
  );
}
