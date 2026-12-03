-- Etapa 3 · acesso do redirecionador (Cloudflare Worker).
-- O Worker NÃO usa chave administrativa. Ele chama uma única função, com a chave pública do projeto
-- + um segredo próprio (guardado como secret na Cloudflare). No banco fica só o hash do segredo.

create table privado.redirecionador_chave (
  id boolean primary key default true check (id),  -- no máximo uma linha
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  trocada_em timestamptz not null default now()
);
alter table privado.redirecionador_chave enable row level security;
revoke all on privado.redirecionador_chave from public, anon, authenticated;

create function privado.chave_redirecionador_ok(p_chave text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_chave) >= 32, false) and exists (
    select 1 from privado.redirecionador_chave k
    where k.hash = encode(sha256(convert_to(p_chave, 'UTF8')), 'hex')
  );
$$;
revoke all on function privado.chave_redirecionador_ok(text) from public, anon, authenticated;

-- Slug "saude" é a rota de verificação do Worker; nenhum link pode usar.
alter table public.links add constraint links_slug_reservado check (slug is null or slug not in ('saude'));

-- Registra o clique e devolve o destino do link, numa ida só.
--  * chave errada: erro 28000 (a API responde 401/403). O Worker trata como falha de configuração.
--  * slug que não existe: nenhuma linha.
--  * link desativado: uma linha com ativo = false e sem URL; o clique não é gravado
--    (a pessoa vê "oferta encerrada", não chegou na loja).
--  * mesmo evento de novo (fila reenviando): não conta duas vezes.
create function public.registrar_clique(
  p_chave text,
  p_slug text,
  p_evento uuid,
  p_tipo public.tipo_clique,
  p_ocorrido_em timestamptz default null,
  p_pais text default null,
  p_aparelho text default null,
  p_origem text default null
) returns table (url text, ativo boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_link public.links%rowtype;
begin
  if not privado.chave_redirecionador_ok(p_chave) then
    raise exception 'chave do redirecionador inválida' using errcode = '28000';
  end if;
  select * into v_link from public.links l where l.slug = p_slug and l.modo = 'redirecionado';
  if not found then
    return;
  end if;
  if not v_link.ativo then
    return query select null::text, false;
    return;
  end if;
  if p_evento is not null then
    insert into public.cliques (evento_id, link_id, organizacao_id, perfil_id, ocorrido_em, tipo, pais, aparelho, origem)
    values (
      p_evento, v_link.id, v_link.organizacao_id, v_link.perfil_id,
      -- horário vindo da fila pode atrasar, mas não pode ser do futuro nem de muito tempo atrás
      least(greatest(coalesce(p_ocorrido_em, now()), now() - interval '7 days'), now()),
      coalesce(p_tipo, 'valido'),
      case when p_pais ~ '^[A-Z]{2}$' then p_pais end,
      case when p_aparelho in ('celular', 'computador', 'tablet') then p_aparelho end,
      left(p_origem, 120)
    )
    on conflict (evento_id) do nothing;
  end if;
  return query select v_link.url_afiliada, true;
end $$;

revoke all on function public.registrar_clique(text, text, uuid, public.tipo_clique, timestamptz, text, text, text)
  from public, authenticated;
grant execute on function public.registrar_clique(text, text, uuid, public.tipo_clique, timestamptz, text, text, text)
  to anon;
