import { NOME_CANAL, type CanalTipo } from '@central/contratos';
import { useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { LerLink } from '../componentes/LerLink.tsx';

// Ordem das abas: Stories primeiro (canal principal da parceira).
const ABAS: CanalTipo[] = ['stories', 'whatsapp', 'telegram'];
const NOME_ABA: Record<CanalTipo, string> = { ...NOME_CANAL, stories: 'Stories' };

const ACAO: Record<CanalTipo, { principal: string; confirmar: string; tamanho: string; formato: 'story' | 'feed' }> = {
  stories: { principal: 'Salvar story em PNG', confirmar: 'Já publiquei no Instagram', tamanho: '1080 × 1920', formato: 'story' },
  whatsapp: { principal: 'Salvar arte em PNG', confirmar: 'Marcar grupos onde enviei', tamanho: '1200 × 1000', formato: 'feed' },
  telegram: { principal: 'Salvar arte em PNG', confirmar: 'Publicar no Telegram', tamanho: '1200 × 1000', formato: 'feed' },
};

export function NovaOferta() {
  const [link, setLink] = useState('');
  const [aba, setAba] = useState<CanalTipo>('stories');
  const [frase, setFrase] = useState('');
  const [modelo, setModelo] = useState<'estudio' | 'editorial'>('estudio');
  const a = ACAO[aba];
  const story = aba === 'stories';

  return (
    <div className="pilha">
      <Cabecalho titulo="Nova oferta" />
      <LerLink valor={link} aoMudar={setLink} />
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
                onClick={() => setAba(c)}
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
                <div className="nome-produto">Produto, preço e cupom</div>
                <small>Aparecem aqui depois de ler o link (Etapa 5).</small>
              </div>
            </div>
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
              <button type="button" className="principal" disabled title="A arte é gerada na Etapa 6">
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
