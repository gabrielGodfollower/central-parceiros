-- Tira as funções de acesso do schema público (que o Supabase expõe em /rest/v1/rpc).
-- As políticas continuam usando as mesmas funções (o Postgres guarda a referência, não o nome).
-- Aviso do Supabase resolvido: "Signed-In Users Can Execute SECURITY DEFINER Function".
create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

alter function public.pode_ver_perfil(uuid) set schema privado;
alter function public.eh_membro(uuid) set schema privado;
alter function public.eh_admin(uuid) set schema privado;
