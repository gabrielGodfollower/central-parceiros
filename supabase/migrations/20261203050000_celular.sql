-- Etapa 6b: "Abrir no celular". O programa sobe o story (PNG) e o link do adesivo (JSON) para o
-- Storage, e o redirecionador mostra uma página temporária (24 h) em /c/<código>.
-- Pasta pública com nome sorteado (128 bits): quem tem o link vê a imagem e o link do adesivo,
-- que vão ser públicos no Instagram de qualquer jeito. Ninguém lista a pasta, só o dono vê e
-- apaga os próprios arquivos, e não dá para sobrescrever (sem política de update).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('celular', 'celular', true, 10485760, array['image/png', 'application/json'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Quem opera algum perfil (conta liberada pelo admin) pode mandar story para o celular.
create function privado.opera_algum_perfil()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membro_perfil mp where mp.usuario_id = (select auth.uid()));
$$;
revoke all on function privado.opera_algum_perfil() from public, anon;
grant execute on function privado.opera_algum_perfil() to authenticated;

create policy celular_enviar on storage.objects for insert to authenticated
  with check (
    bucket_id = 'celular'
    and name ~ '^[A-Za-z0-9_-]{22}\.(png|json)$'
    and (select privado.opera_algum_perfil())
  );

create policy celular_ver_os_seus on storage.objects for select to authenticated
  using (bucket_id = 'celular' and owner_id = (select auth.uid())::text);

create policy celular_apagar_os_seus on storage.objects for delete to authenticated
  using (bucket_id = 'celular' and owner_id = (select auth.uid())::text);
