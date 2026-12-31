-- Rodar depois de banco.sql. Em instalação nova, troque o e-mail pelo do administrador.
alter table public.perfis add column email text, add column admin boolean not null default false, add column criado_em timestamptz not null default now();
insert into public.perfis(id,nome,email,criado_em)
select id, coalesce(raw_user_meta_data->>'nome', split_part(email,'@',1)), email, created_at from auth.users
on conflict (id) do update set email=excluded.email;
update public.perfis set admin=true, aprovado=true where email='SEU-EMAIL';
create schema privado;
grant usage on schema privado to authenticated;
alter function public.aprovado() set schema privado;
alter function public.novo_perfil() set schema privado;
create or replace function privado.novo_perfil() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into perfis(id,nome,email) values(new.id,new.raw_user_meta_data->>'nome',new.email); return new; end $$;
create function privado.eh_admin() returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select admin and aprovado from perfis where id=auth.uid()),false) $$;
revoke execute on all functions in schema privado from public, anon;
grant execute on function privado.aprovado(), privado.eh_admin() to authenticated;
create policy admin_ve on public.perfis for select to authenticated using (privado.eh_admin());
create policy admin_aprova on public.perfis for update to authenticated using (privado.eh_admin() and id<>auth.uid()) with check (privado.eh_admin());
revoke insert,update,delete on public.perfis from anon, authenticated;
grant update(aprovado) on public.perfis to authenticated;
revoke all on public.equipamentos, public.referencias, public.componentes from anon;
alter table public.componentes add constraint pai_diferente_filho check (pai<>filho);
create index componentes_filho_idx on public.componentes(filho);
alter table public.referencias add column atualizado_em timestamptz not null default now(), add column atualizado_por uuid default auth.uid();
alter table public.componentes add column atualizado_em timestamptz not null default now(), add column atualizado_por uuid default auth.uid();
create function privado.carimbar() returns trigger language plpgsql set search_path=public as $$
begin new.atualizado_em=now(); new.atualizado_por=auth.uid(); return new; end $$;
create trigger carimbo before update on public.referencias for each row execute function privado.carimbar();
create trigger carimbo before update on public.componentes for each row execute function privado.carimbar();
