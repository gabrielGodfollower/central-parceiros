# Primeiro acesso ao Vitrine Studio

O programa pede e-mail e senha. As contas são criadas por vocês no Supabase (não existe "criar conta"
dentro do programa), e cada conta só vê os perfis liberados para ela.

## 1. Fechar o cadastro aberto (uma vez)

Supabase → **Authentication** → **Sign In / Providers** → desligue **Allow new users to sign up**.
Assim ninguém cria conta sozinho. (Mesmo se criasse, não veria nada: sem vínculo, a RLS esconde tudo.)

## 2. Criar as contas

Supabase → **Authentication** → **Users** → **Add user** → **Create new user**:
e-mail, senha e marque **Auto Confirm User**. Repita para cada pessoa (Pit, Huendson, parceira).

## 3. Criar a parceria, o perfil e liberar o acesso

Supabase → **SQL Editor**. Troque os e-mails e o nome/@ do perfil e rode:

```sql
with org as (
  insert into public.organizacoes (nome) values ('Parceria 01') returning id
), perfil as (
  insert into public.perfis (organizacao_id, nome, apelido)
  select id, 'Nome da parceira', '@arroba_da_parceira' from org
  returning id, organizacao_id
), pessoas (email, papel) as (
  values
    ('email-do-pit@exemplo.com', 'admin'::public.papel_membro),
    ('email-do-huendson@exemplo.com', 'admin'),
    ('email-da-parceira@exemplo.com', 'parceira')
), novos_membros as (
  insert into public.membros (organizacao_id, usuario_id, papel)
  select o.id, u.id, p.papel
  from org o join pessoas p on true join auth.users u on lower(u.email) = lower(p.email)
  returning organizacao_id, usuario_id
)
insert into public.membro_perfil (organizacao_id, usuario_id, perfil_id)
select m.organizacao_id, m.usuario_id, pf.id
from novos_membros m join perfil pf on pf.organizacao_id = m.organizacao_id
returning usuario_id;
```

O resultado deve ter uma linha por pessoa. Se vier menos, algum e-mail não bate com a conta criada no passo 2.

## 4. Entrar no programa

Abra o Vitrine Studio, entre com o e-mail e a senha. O rodapé do menu mostra o @ do perfil.
Se aparecer "Sua conta ainda não está ligada a nenhum perfil", o passo 3 não incluiu aquele e-mail.

A sessão fica guardada no **Cofre do Windows** (Gerenciador de Credenciais → Credenciais do Windows →
`com.centralparceiros.app`). Para sair, use o botão de sair no menu ou em Configurações.
