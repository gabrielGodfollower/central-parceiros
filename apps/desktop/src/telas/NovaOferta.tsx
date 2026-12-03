import { NOME_CANAL, NOME_LOJA, type CanalTipo } from '@central/contratos';
import { ADAPTADORES, lojaConfigurada, type DadosPorLoja } from '@central/lojas';
import { formatarPreco, lerPreco } from '@central/nucleo';
import { useEffect, useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { LerLink } from '../componentes/LerLink.tsx';
import type { Pagina } from '../componentes/navegacao.ts';
import type { Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import { gerarLinkDoCanal, lerProduto, type Leitura, type LinkGerado } from '../servicos/gerarLink.ts';

// Ordem das abas: Stories primeiro (canal principal da parceira).
const ABAS: CanalTipo[] = ['stories', 'whatsapp', 'telegram'];
const NOME_ABA: Record<CanalTipo, string> = { ...NOME_CANAL, stories: 'Stories' };

const ACAO: Record<CanalTipo, { principal: string; confirmar: string; tamanho: string; formato: 'story' | 'feed' }> = {
  stories: { principal: 'Salvar story em PNG', confirmar: 'Já publiquei no Instagram', tamanho: '1080 × 1920', formato: 'story' },
  whatsapp: { principal: 'Salvar arte em PNG', confirmar: 'Marcar grupos onde enviei', tamanho: '1200 × 1000', formato: 'feed' },
  telegram: { principal: 'Salvar arte em PNG', confirmar: 'Publicar no Telegram', tamanho: '1200 × 1000', formato: 'feed' },
};

export function NovaOferta(props: {
  perfil: Perfil | undefined;
  servicos: Servicos;
  link: string;
  aoMudarLink: (v: string) => void;
  irPara: (p: Pagina) => void;
}) {
  const { perfil, servicos } = props;
  const [aba, setAba] = useState<CanalTipo>('stories');
  const [frase, setFrase] = useState('');
  const [modelo, setModelo] = useState<'estudio' | 'editorial'>('estudio');

  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [lendo, setLendo] = useState(false);
  const [nome, setNome] = useState('');
  const [precoTexto, setPrecoTexto] = useState('');
  const [cupom, setCupom] = useState('');
  const [comoEsta, setComoEsta] = useState(false);
  const [ofertaId, setOfertaId] = useState<string | null>(null);
  const [gerados, setGerados] = useState<Partial<Record<CanalTipo, LinkGerado>>>({});
  const [gerando, setGerando] = useState(false);
  const [erroLink, setErroLink] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const [afiliados, setAfiliados] = useState<DadosPorLoja | null>(null);
  const [segredoShopee, setSegredoShopee] = useState(false);

  useEffect(() => {
    if (!perfil) return;
    let vivo = true;
    servicos.banco
      .carregarAfiliados(perfil.id)
      .then((d) => vivo && setAfiliados(d))
      .catch(() => vivo && setAfiliados({}));
    servicos.ponte
      .segredoExiste('shopee', perfil.id)
      .then((s) => vivo && setSegredoShopee(s))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [perfil, servicos]);

  const a = ACAO[aba];
  const story = aba === 'stories';
  const preco = lerPreco(precoTexto);
  const lido = leitura?.ok ? leitura : null;
  const gerado = gerados[aba];

  function mudarLink(v: string) {
    props.aoMudarLink(v);
    setLeitura(null);
    setOfertaId(null);
    setGerados({});
    setComoEsta(false);
    setErroLink(null);
  }

  /** Mudou o produto depois de gerar um link: o próximo link vai para uma oferta nova, com os dados novos. */
  function mudarProduto(aplicar: () => void) {
    aplicar();
    setOfertaId(null);
  }

  async function ler() {
    setLendo(true);
    setErroLink(null);
    try {
      setLeitura(await lerProduto(props.link, servicos.ponte));
    } finally {
      setLendo(false);
    }
  }

  // O que falta para gerar o link deste canal (null = pode gerar).
  let pendencia: { texto: string; config?: boolean } | null = null;
  if (lido) {
    const loja = lido.loja;
    if (!perfil) pendencia = { texto: 'Sua conta ainda não está ligada a nenhum perfil.' };
    else if (!comoEsta && afiliados === null) pendencia = { texto: 'Carregando seus dados de afiliado…' };
    else if (!comoEsta && !lojaConfigurada(loja, afiliados?.[loja]))
      pendencia = { texto: `Faltam seus dados de afiliado da ${NOME_LOJA[loja]}.`, config: true };
    else if (!comoEsta && loja === 'shopee' && !servicos.ponte.disponivel)
      pendencia = { texto: 'A API da Shopee só funciona no programa instalado.' };
    else if (!comoEsta && loja === 'shopee' && !segredoShopee)
      pendencia = { texto: 'A senha da API da Shopee não está guardada neste computador.', config: true };
    else if (!nome.trim()) pendencia = { texto: 'Escreva o nome do produto para gerar o link.' };
    else if (!preco.ok) pendencia = { texto: 'Confira o preço (ex.: 189,90).' };
  }

  async function gerar() {
    if (!lido || !perfil || pendencia || !preco.ok) return;
    setGerando(true);
    setErroLink(null);
    setCopiado(false);
    try {
      const novo = await gerarLinkDoCanal(
        {
          perfil,
          canal: aba,
          leitura: lido,
          produto: { nome, preco: preco.valor, cupom: cupom || null },
          dados: afiliados?.[lido.loja],
          comoEsta,
          ofertaId,
        },
        { banco: servicos.banco, ponte: servicos.ponte, aoCriarOferta: setOfertaId },
      );
      setGerados((g) => ({ ...g, [aba]: novo }));
    } catch (e) {
      setErroLink(e instanceof Error ? e.message : 'Não foi possível gerar o link.');
    } finally {
      setGerando(false);
    }
  }

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      setErroLink('Não consegui copiar. Selecione o link e use Ctrl+C.');
    }
  }

  const precoMostrado = preco.ok && preco.valor !== null ? formatarPreco(preco.valor) : null;

  return (
    <div className="pilha">
      <Cabecalho titulo="Nova oferta" />
      <LerLink valor={props.link} aoMudar={mudarLink} aoLer={() => void ler()} lendo={lendo} leitura={leitura}>
        {lido && (
          <div className="campos-produto">
            <label className="campo-rotulo">
              Nome do produto
              <input value={nome} maxLength={200} placeholder="Como vai aparecer na arte e no texto" onChange={(e) => mudarProduto(() => setNome(e.target.value))} />
            </label>
            <label className="campo-rotulo">
              Preço
              <input
                value={precoTexto}
                inputMode="decimal"
                placeholder="189,90"
                aria-invalid={!preco.ok}
                onChange={(e) => mudarProduto(() => setPrecoTexto(e.target.value))}
              />
            </label>
            <label className="campo-rotulo">
              Cupom
              <input value={cupom} maxLength={60} spellCheck={false} placeholder="Opcional" onChange={(e) => mudarProduto(() => setCupom(e.target.value))} />
            </label>
          </div>
        )}
      </LerLink>
      <div className="compositor">
        <section className="painel">
          <div className="abas" role="tablist" aria-label="Canais">
            {ABAS.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                id={`aba-${c}`}
                aria-selected={aba === c}
                aria-controls="painel-canal"
                className="aba"
                onClick={() => {
                  setAba(c);
                  setErroLink(null);
                  setCopiado(false);
                }}
              >
                {NOME_ABA[c]}
              </button>
            ))}
          </div>
          <div className="pilha" id="painel-canal" role="tabpanel" aria-labelledby={`aba-${aba}`}>
            <div className="resumo-produto">
              <div className="miniatura" aria-hidden />
              <div>
                <small>Confira antes de postar</small>
                <div className="nome-produto">{nome.trim() || 'Produto, preço e cupom'}</div>
                <small>
                  {!lido
                    ? 'Aparecem aqui depois de ler o link.'
                    : [precoMostrado && (cupom ? `${precoMostrado} com o cupom ${cupom}` : precoMostrado), NOME_LOJA[lido.loja]]
                        .filter(Boolean)
                        .join(' · ')}
                </small>
              </div>
            </div>
            <hr className="divisoria" />
            <BlocoLink
              aba={aba}
              lido={lido}
              gerado={gerado}
              gerando={gerando}
              pendencia={pendencia}
              comoEsta={comoEsta}
              aoMudarComoEsta={(v) => {
                setComoEsta(v);
                setOfertaId(null);
              }}
              erro={erroLink}
              copiado={copiado}
              aoGerar={() => void gerar()}
              aoCopiar={(t) => void copiar(t)}
              abrirConfiguracoes={() => props.irPara('configuracoes')}
            />
            <hr className="divisoria" />
            <label className="campo-rotulo">
              {story ? 'Sua frase (opcional)' : 'Texto da publicação'}
              <textarea
                maxLength={story ? 120 : 1000}
                placeholder={story ? 'Escreva com a sua voz' : 'O texto pronto aparece aqui'}
                value={frase}
                onChange={(e) => setFrase(e.target.value)}
              />
            </label>
            <div className="linha">
              <span>Modelo</span>
              <div className="segmentado">
                <button type="button" aria-pressed={modelo === 'estudio'} onClick={() => setModelo('estudio')}>
                  Estúdio
                </button>
                <button type="button" aria-pressed={modelo === 'editorial'} onClick={() => setModelo('editorial')}>
                  Editorial
                </button>
              </div>
            </div>
            <hr className="divisoria" />
            <div className="acoes">
              <button type="button" disabled title="A arte é gerada na Etapa 6">
                {a.principal}
              </button>
              {!story && (
                <button type="button" disabled title="O texto é montado na Etapa 6">
                  Copiar texto
                </button>
              )}
            </div>
            <button type="button" className="link" disabled title="O registro de envio entra na Etapa 7">
              {a.confirmar}
            </button>
          </div>
        </section>
        <section className="previa" aria-label={story ? 'Prévia do story' : 'Prévia da arte'}>
          <div className="linha">
            <strong>{story ? 'Prévia do story' : 'Prévia da arte'}</strong>
            <span className="apoio">{a.tamanho}</span>
          </div>
          <div className={`moldura ${a.formato}`}>
            {story && <span className="area-adesivo">Área livre para o adesivo do link</span>}
            <span className="moldura-texto">A arte aparece aqui depois de ler o produto.</span>
            <span className="selo-publicidade">Publicidade · link de afiliada</span>
          </div>
        </section>
      </div>
    </div>
  );
}

function BlocoLink(props: {
  aba: CanalTipo;
  lido: Extract<Leitura, { ok: true }> | null;
  gerado: LinkGerado | undefined;
  gerando: boolean;
  pendencia: { texto: string; config?: boolean } | null;
  comoEsta: boolean;
  aoMudarComoEsta: (v: boolean) => void;
  erro: string | null;
  copiado: boolean;
  aoGerar: () => void;
  aoCopiar: (texto: string) => void;
  abrirConfiguracoes: () => void;
}) {
  const nomeAba = NOME_ABA[props.aba];
  const { lido, gerado } = props;
  const direto = lido ? ADAPTADORES[lido.loja].modo === 'direto' : false;

  return (
    <div className="bloco-link">
      <div className="linha">
        <strong>Link do {nomeAba}</strong>
        {lido && <span className="apoio">{direto ? 'Direto na Amazon' : 'Conta os cliques deste canal'}</span>}
      </div>
      {!lido ? (
        <small>Leia o link do produto para gerar o link deste canal.</small>
      ) : gerado ? (
        <>
          <div className="linha-url">
            <textarea
              readOnly
              rows={2}
              className="link-gerado"
              value={gerado.publico}
              aria-label={`Link do ${nomeAba}`}
              onFocus={(e) => e.target.select()}
            />
            <button type="button" onClick={() => props.aoCopiar(gerado.publico)}>
              {props.copiado ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <small>
            {gerado.modo === 'direto'
              ? 'A Amazon pede que o público veja que vai para a Amazon: este link é direto, e cliques e vendas aparecem no relatório da Amazon.'
              : 'Cada link curto conta os cliques separados. Para outro post do mesmo produto, gere outro link.'}
          </small>
          {gerado.aviso && <small className="resultado aviso">{gerado.aviso}</small>}
          <button type="button" className="link" disabled={props.gerando} onClick={props.aoGerar}>
            Gerar outro link para {nomeAba}
          </button>
        </>
      ) : (
        <>
          <label className="marcar">
            <input type="checkbox" checked={props.comoEsta} onChange={(e) => props.aoMudarComoEsta(e.target.checked)} />
            O link que colei já é o meu link de afiliado (usar como está)
          </label>
          {props.pendencia && (
            <small className="resultado aviso">
              {props.pendencia.texto}{' '}
              {props.pendencia.config && (
                <button type="button" className="link" onClick={props.abrirConfiguracoes}>
                  Abrir Configurações
                </button>
              )}
            </small>
          )}
          <div className="acoes">
            <button type="button" className="principal" disabled={!!props.pendencia || props.gerando} onClick={props.aoGerar}>
              {props.gerando ? 'Gerando…' : `Gerar link do ${nomeAba}`}
            </button>
          </div>
        </>
      )}
      {props.erro && (
        <p className="resultado erro" role="alert">
          {props.erro}
        </p>
      )}
    </div>
  );
}
