-- 0022 — Conta por telefone (ADR-032): criar conta com nome, telefone de Moçambique, palavra-passe e número de BI;
-- entrar com telefone + palavra-passe; recuperar a conta com telefone + BI. O e-mail passa a opcional (contas antigas mantêm-no).
-- Reversão: drop function auth_register_phone(text, text, text, text), auth_user_by_phone(text), auth_password_reset_bi(text, text, text);
--   drop index app_users_phone_uq, app_users_bi_uq; alter table app_users drop column bi_number;
--   alter table app_users alter column email set not null  (só depois de dar e-mail às contas criadas por telefone, senão falha);
--   convites: drop index organization_invites_phone_uq; alter table organization_invites drop constraint organization_invites_contacto,
--   drop column phone, alter column email set not null (idem); repor auth_invite_accept da 0001.

-- telefones repetidos já existentes impedem o índice único: parar com mensagem clara, sem mexer em dados
do $$
declare n int;
begin
  select count(*) into n from (select phone from app_users where phone is not null group by phone having count(*) > 1) x;
  if n > 0 then raise exception '0022: há % telefone(s) repetido(s) em app_users; resolver à mão antes de aplicar esta migração', n; end if;
end $$;

alter table app_users alter column email drop not null;
alter table app_users add column bi_number text check (bi_number ~ '^[0-9]{12}[A-Z]$');
create unique index app_users_phone_uq on app_users (phone) where phone is not null;
create unique index app_users_bi_uq on app_users (bi_number) where bi_number is not null;
-- bi_number NÃO é concedido à app_api (dado pessoal): só as funções abaixo o leem/escrevem.

/** Criar conta por telefone: utilizador + organização (com o nome da pessoa, editável) + owner + trial de 60 dias. */
create or replace function auth_register_phone(p_phone text, p_password_hash text, p_full_name text, p_bi text)
returns table (user_id uuid, organization_id uuid)
language plpgsql security definer set search_path = public as $$
declare u uuid; o uuid; trial uuid;
begin
  insert into app_users (email, password_hash, full_name, phone, bi_number)
    values (null, p_password_hash, p_full_name, p_phone, p_bi) returning id into u;
  insert into organizations (name, phone) values (p_full_name, p_phone) returning id into o;
  insert into organization_members (organization_id, user_id, role) values (o, u, 'owner');
  select id into trial from plans where code = 'trial';
  insert into subscriptions (organization_id, plan_id, status, period_end) values (o, trial, 'trial', now() + interval '60 days');
  insert into audit_logs (organization_id, actor_type, actor_id, action, entity, entity_id)
    values (o, 'member', u, 'organizacao.criar', 'organizations', o);
  return query select u, o;
end $$;

create or replace function auth_user_by_phone(p_phone text)
returns table (id uuid, password_hash text, full_name text)
language sql stable security definer set search_path = public as
$$ select id, password_hash, full_name from app_users where phone = p_phone $$;

/** Recuperar a conta: só se o telefone e o BI forem da MESMA conta. Muda a palavra-passe, termina as sessões antigas
 *  e fica em audit_logs. Devolve o id do utilizador (ou null, sem dizer porquê). */
create or replace function auth_password_reset_bi(p_phone text, p_bi text, p_new_hash text) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid; org uuid;
begin
  select id into u from app_users where phone = p_phone and bi_number = p_bi;
  if u is null then return null; end if;
  update app_users set password_hash = p_new_hash where id = u;
  update auth_sessions set revoked_at = now() where user_id = u and revoked_at is null;
  select organization_id into org from organization_members where user_id = u order by created_at limit 1;
  insert into audit_logs (organization_id, actor_type, actor_id, action, entity, entity_id)
    values (org, 'member', u, 'conta.recuperar_bi', 'app_users', u);
  return u;
end $$;

-- ── Convites de membros por telefone (as contas novas não têm e-mail) ──
alter table organization_invites alter column email drop not null;
alter table organization_invites add column phone text check (phone ~ '^\+[1-9][0-9]{7,14}$');
alter table organization_invites add constraint organization_invites_contacto check (email is not null or phone is not null);
create unique index organization_invites_phone_uq on organization_invites (organization_id, phone) where accepted_at is null and phone is not null;

create or replace function auth_invite_accept(p_token_hash text, p_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare i organization_invites; em citext; ph text;
begin
  select email, phone into em, ph from app_users where id = p_user;
  select * into i from organization_invites where token_hash = p_token_hash and accepted_at is null and expires_at > now() for update;
  -- o convite é para um telefone OU um e-mail: tem de ser o da conta que aceita
  if i.id is null or not ((i.phone is not null and i.phone = ph) or (i.email is not null and i.email = em)) then return null; end if;
  insert into organization_members (organization_id, user_id, role, invited_by)
    values (i.organization_id, p_user, i.role, i.invited_by) on conflict (organization_id, user_id) do nothing;
  update organization_invites set accepted_at = now() where id = i.id;
  insert into audit_logs (organization_id, actor_type, actor_id, action, entity, entity_id)
    values (i.organization_id, 'member', p_user, 'membro.aceitar_convite', 'organization_members', p_user);
  return i.organization_id;
end $$;
