import type { CanalTipo } from '@central/contratos';
import { useEffect, useState, type FormEvent } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { Carregando } from '../componentes/Numeros.tsx';
import type { Servicos, StatusBot } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import type { DestinoLinha } from '../servicos/painel.ts';

const CANAIS: { tipo: CanalTipo; titulo: string; como: string; novo: string | null; exemplo: string }[] = [
  { tipo: 'stories', titulo: 'Stories', como: 'Instagram · arte do story + adesivo de link', novo: null, exemplo: '' },
  { tipo: 'whatsapp', titulo: 'WhatsApp', como: 'Grupos · copiar texto e arte, colar no grupo', novo: 'Adicionar grupo', exemplo: 'Grupo de ofertas 1' },
  { tipo: 'telegram', titulo: 'Telegram', como: 'Canal · copiar texto e arte, colar no canal', novo: 'Adicionar canal', exemplo: 'Canal de ofertas' },
];

/** Onde cada perfil divulga. Cada grupo ou canal vira um destino: as publicações e os cliques ficam separados por ele. */
export function Canais(props: { perfil: Perfil | undefined; servicos: Servicos; irParaNovaOferta: () => void }) {
  const { perfil, servicos } = props;
  const [destinos, setDestinos] = useState<DestinoLinha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const [novo, setNovo] = useState<CanalTipo | null>(null);
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erroNovo, setErroNovo] = useState<string | null>(null);
  const [sobreBot, setSobreBot] = useState(false);
  /** Token do bot guardado no Cofre deste computador (um bot por perfil). */
  const [temToken, setTemToken] = useState(false);
  const [ligando, setLigando] = useState<DestinoLinha | null>(null);
  const [canalBot, setCanalBot] = useState('');
  const [token, setToken] = useState('');
  const [conferindo, setConferindo] = useState(false);
  const [erroBot, setErroBot] = useState<string | null>(null);
  const [okBot, setOkBot] = useState<string | null>(null);

  useEffect(() => {
    if (!perfil) return;
    let vivo = true;
    setErro(null);
    servicos.banco
      .listarDestinos(perfil.id)
      .then((d) => vivo && setDestinos(d))
      .catch((e: unknown) => vivo && setErro(e instanceof Error ? e.message : 'Não consegui carregar os canais.'));
    servicos.ponte
      .telegramTokenExiste(perfil.id)
      .then((t) => vivo && setTemToken(t))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [perfil, servicos, versao]);

  function abrirLigar(d: DestinoLinha) {
    setLigando(d);
    setCanalBot(d.chat ?? '');
    setToken('');
    setErroBot(null);
  }

  function explicarStatus(s: StatusBot): string | null {
    if (s.podePublicar) return null;
    if (s.administrador) return `O bot ${s.bot} é administrador de "${s.canal}", mas sem a permissão "Publicar mensagens". Ligue essa permissão e confira de novo.`;
    return `O bot ${s.bot} ainda não é administrador de "${s.canal}". No canal: Administradores › Adicionar administrador › ${s.bot}, com "Publicar mensagens".`;
  }

  async function ligarBot(e: FormEvent) {
    e.preventDefault();
    if (!perfil || !ligando || !canalBot.trim()) return;
    setConferindo(true);
    setErroBot(null);
    setOkBot(null);
    try {
      if (token.trim()) {
        await servicos.ponte.telegramGravarToken(perfil.id, token.trim());
        setTemToken(true);
        setToken('');
      }
      const { canal, status } = await servicos.ponte.telegramConferir(perfil.id, canalBot);
      const problema = explicarStatus(status);
      if (problema) {
        setErroBot(problema);
        return;
      }
      await servicos.banco.ligarBot(perfil, ligando.id, canal);
      const id = ligando.id;
      setDestinos((atual) => atual?.map((x) => (x.id === id ? { ...x, chat: canal } : x)) ?? null);
      setOkBot(`Pronto: ${status.bot} publica em "${status.canal}" (${canal}).`);
      setLigando(null);
    } catch (err) {
      setErroBot(err instanceof Error ? err.message : 'Não consegui conferir o bot.');
    } finally {
      setConferindo(false);
    }
  }

  async function desligarBot() {
    if (!perfil || !ligando) return;
    setConferindo(true);
    setErroBot(null);
    try {
      await servicos.banco.ligarBot(perfil, ligando.id, null);
      const id = ligando.id;
      setDestinos((atual) => atual?.map((x) => (x.id === id ? { ...x, chat: null } : x)) ?? null);
      setOkBot(null);
      setLigando(null);
    } catch (err) {
      setErroBot(err instanceof Error ? err.message : 'Não consegui desligar.');
    } finally {
      setConferindo(false);
    }
  }

  async function adicionar(e: FormEvent) {
    e.preventDefault();
    if (!perfil || !novo || !nome.trim()) return;
    setSalvando(true);
    setErroNovo(null);
    try {
      const d = await servicos.banco.criarDestino(perfil, novo, nome);
      setDestinos((atual) => [...(atual ?? []), d]);
      setNovo(null);
      setNome('');
    } catch (err) {
      setErroNovo(err instanceof Error ? err.message : 'Não consegui salvar.');
    } finally {
      setSalvando(false);
    }
  }

  async function remover(d: DestinoLinha) {
    if (!perfil) return;
    try {
      await servicos.banco.desativarDestino(perfil, d.id);
      setDestinos((atual) => atual?.map((x) => (x.id === d.id ? { ...x, ativo: false } : x)) ?? null);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui remover.');
    }
  }

  const canalNovo = CANAIS.find((c) => c.tipo === novo);

  return (
    <div className="pilha">
      <Cabecalho titulo="Canais" />
      {!destinos ? (
        <section className="painel">{perfil ? <Carregando erro={erro} recarregar={() => setVersao((v) => v + 1)} /> : <p>Sua conta ainda não está ligada a um perfil.</p>}</section>
      ) : (
        CANAIS.map((c) => {
          const ativos = destinos.filter((d) => d.tipo === c.tipo && d.ativo);
          return (
            <section className="painel lista" key={c.tipo} aria-labelledby={`canal-${c.tipo}`}>
              <div className="cabeca">
                <div>
                  <h2 id={`canal-${c.tipo}`}>{c.titulo}</h2>
                  <small className="apoio">{c.como}</small>
                </div>
                {c.novo ? (
                  <button type="button" onClick={() => (setNovo(c.tipo), setNome(''), setErroNovo(null))}>
                    {c.novo}
                  </button>
                ) : (
                  <button type="button" onClick={props.irParaNovaOferta}>
                    Preparar story
                  </button>
                )}
              </div>
              {ativos.length === 0 ? (
                <p className="apoio">
                  {c.tipo === 'stories'
                    ? 'O Instagram entra sozinho na primeira vez que você marcar “Já publiquei no Instagram”.'
                    : `Nenhum ${c.tipo === 'whatsapp' ? 'grupo' : 'canal'} cadastrado ainda.`}
                </p>
              ) : (
                ativos.map((d) => (
                  <div className="item-lista" key={d.id}>
                    <div>
                      <h3>{d.nome}</h3>
                      <small className={d.chat && temToken ? 'resultado ok' : 'apoio'}>
                        {c.tipo !== 'telegram'
                          ? 'Ativo'
                          : d.chat && temToken
                            ? `Bot ligado: publica em ${d.chat}`
                            : d.chat
                              ? `${d.chat} · falta o token do bot neste computador`
                              : 'Publicação manual'}
                      </small>
                    </div>
                    <div className="acoes">
                      {c.tipo === 'telegram' && (
                        <button type="button" onClick={() => abrirLigar(d)}>
                          {d.chat && temToken ? 'Conferir bot' : 'Ligar o bot'}
                        </button>
                      )}
                      <button type="button" className="link" onClick={() => void remover(d)}>
                        Remover
                      </button>
                    </div>
                  </div>
                ))
              )}
              {c.tipo === 'telegram' && (
                <>
                  {okBot && (
                    <p className="resultado ok" role="status">
                      {okBot}
                    </p>
                  )}
                  <button type="button" className="link" onClick={() => setSobreBot(true)}>
                    Como funciona o bot do Telegram
                  </button>
                </>
              )}
            </section>
          );
        })
      )}
      {erro && destinos && (
        <p className="resultado erro" role="alert">
          {erro}
        </p>
      )}
      <Dialogo
        aberto={!!novo}
        titulo={canalNovo?.novo ?? ''}
        aoFechar={() => setNovo(null)}
        acoes={
          <>
            <button type="button" onClick={() => setNovo(null)}>
              Cancelar
            </button>
            <button type="submit" form="form-destino" className="principal" disabled={salvando || !nome.trim()}>
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </>
        }
      >
        <form id="form-destino" className="pilha-compacta" onSubmit={(e) => void adicionar(e)}>
          <label className="campo-rotulo">
            Nome
            <input value={nome} maxLength={80} placeholder={canalNovo?.exemplo} onChange={(e) => setNome(e.target.value)} autoFocus />
          </label>
          <small>É só para você reconhecer na hora de marcar onde enviou. Nada é enviado para o grupo.</small>
          {erroNovo && (
            <small className="resultado erro" role="alert">
              {erroNovo}
            </small>
          )}
        </form>
      </Dialogo>
      <Dialogo aberto={sobreBot} titulo="Bot do Telegram" aoFechar={() => setSobreBot(false)}>
        <p>
          Com o bot ligado, a aba Telegram da Nova oferta ganha <strong>Publicar no Telegram</strong>: a arte e o texto saem no canal na hora, e a
          publicação já entra em Publicações.
        </p>
        <p>
          O bot é o oficial do Telegram: você cria no @BotFather e coloca como administrador do canal. O token fica no Cofre do Windows deste
          computador, nunca no banco. Sem o bot, continua valendo copiar a arte e o texto e marcar onde publicou.
        </p>
      </Dialogo>
      <Dialogo
        aberto={!!ligando}
        titulo="Ligar o bot do Telegram"
        aoFechar={() => setLigando(null)}
        acoes={
          <>
            {ligando?.chat && (
              <button type="button" className="link" disabled={conferindo} onClick={() => void desligarBot()}>
                Desligar o bot
              </button>
            )}
            <button type="button" onClick={() => setLigando(null)}>
              Cancelar
            </button>
            <button
              type="submit"
              form="form-bot"
              className="principal"
              disabled={conferindo || !canalBot.trim() || (!temToken && !token.trim()) || !servicos.ponte.disponivel}
              title={servicos.ponte.disponivel ? undefined : 'O bot só funciona no programa instalado.'}
            >
              {conferindo ? 'Conferindo…' : 'Conferir e ligar'}
            </button>
          </>
        }
      >
        <form id="form-bot" className="pilha-compacta" onSubmit={(e) => void ligarBot(e)}>
          <ol className="passos">
            <li>
              No Telegram, abra o <strong>@BotFather</strong>, mande <code>/newbot</code> e escolha nome e @ do bot. Ele responde com o token.
            </li>
            <li>
              No canal: <strong>Administradores › Adicionar administrador</strong>, procure o bot e deixe ligado <strong>Publicar mensagens</strong>.
            </li>
            <li>Cole aqui o @ do canal e o token.</li>
          </ol>
          <label className="campo-rotulo">
            @ do canal
            <input value={canalBot} maxLength={64} spellCheck={false} placeholder="@achadinhos_da_jose" onChange={(e) => setCanalBot(e.target.value)} />
          </label>
          <label className="campo-rotulo">
            Token do bot
            <input
              type="password"
              value={token}
              maxLength={80}
              spellCheck={false}
              autoComplete="off"
              placeholder={temToken ? 'Já guardado neste computador' : '123456789:AA…'}
              onChange={(e) => setToken(e.target.value)}
            />
          </label>
          <small>
            O token fica só no Cofre do Windows deste computador: não vai para o banco nem aparece de novo na tela.
            {temToken && ' Para trocar de bot, cole o token novo.'}
          </small>
          {!servicos.ponte.disponivel && <small className="resultado aviso">O bot só funciona no programa instalado.</small>}
          {erroBot && (
            <small className="resultado erro" role="alert">
              {erroBot}
            </small>
          )}
        </form>
      </Dialogo>
    </div>
  );
}
