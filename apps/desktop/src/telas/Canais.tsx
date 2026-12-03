import type { CanalTipo } from '@central/contratos';
import { useEffect, useState, type FormEvent } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { Carregando } from '../componentes/Numeros.tsx';
import type { Servicos } from '../servicos/afiliados.ts';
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

  useEffect(() => {
    if (!perfil) return;
    let vivo = true;
    setErro(null);
    servicos.banco
      .listarDestinos(perfil.id)
      .then((d) => vivo && setDestinos(d))
      .catch((e: unknown) => vivo && setErro(e instanceof Error ? e.message : 'Não consegui carregar os canais.'));
    return () => {
      vivo = false;
    };
  }, [perfil, servicos, versao]);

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
                      <small className="apoio">{c.tipo === 'telegram' ? 'Publicação manual (o bot entra depois)' : 'Ativo'}</small>
                    </div>
                    <button type="button" className="link" onClick={() => void remover(d)}>
                      Remover
                    </button>
                  </div>
                ))
              )}
              {c.tipo === 'telegram' && (
                <button type="button" className="link" onClick={() => setSobreBot(true)}>
                  Publicar sozinho pelo bot do Telegram
                </button>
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
        <p>Hoje a publicação no Telegram é como no WhatsApp: copie a arte e o texto, cole no canal e marque onde publicou.</p>
        <p>
          Depois, quando o canal existir, dá para ligar um bot oficial: você cria o bot no @BotFather, coloca como administrador do canal e
          cola o token aqui. O token fica no Cofre do Windows, nunca no banco.
        </p>
      </Dialogo>
    </div>
  );
}
