-- Aviso de desempenho do Supabase: duas políticas de SELECT na mesma tabela (ver + admin_gerencia "for all").
-- A leitura do admin já está na política "ver"; aqui o admin fica só com inserir, alterar e apagar.
do $$
declare t text;
begin
  foreach t in array array['membros', 'perfis', 'membro_perfil'] loop
    execute format('drop policy admin_gerencia on public.%I', t);
    execute format('create policy admin_insere on public.%I for insert to authenticated with check (privado.eh_admin(organizacao_id))', t);
    execute format('create policy admin_altera on public.%I for update to authenticated using (privado.eh_admin(organizacao_id)) with check (privado.eh_admin(organizacao_id))', t);
    execute format('create policy admin_apaga on public.%I for delete to authenticated using (privado.eh_admin(organizacao_id))', t);
  end loop;
end $$;
