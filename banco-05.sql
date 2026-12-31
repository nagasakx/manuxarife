-- Rodar depois de banco-04.sql. Em instalação nova, troque o e-mail pelo do superadmin.
alter table public.perfis add column superadmin boolean not null default false;
update public.perfis set superadmin=true, admin=true, aprovado=true where email='SEU-EMAIL';
alter table public.perfis add constraint superadmin_completo check (not superadmin or (admin and aprovado));

drop policy admin_aprova on public.perfis;
create policy admin_aprova on public.perfis for update to authenticated
  using (privado.eh_admin() and id<>auth.uid() and not superadmin) with check (privado.eh_admin());

create or replace function public.excluir_conta(alvo uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if not privado.eh_admin() then raise exception 'Apenas administradores podem excluir contas'; end if;
  if alvo = auth.uid() then raise exception 'Você não pode excluir a própria conta'; end if;
  if exists(select 1 from public.perfis where id=alvo and superadmin) then raise exception 'O superadmin não pode ser excluído'; end if;
  delete from auth.users where id = alvo;
end $$;

create or replace function public.definir_nome(alvo uuid, novo text) returns void language plpgsql security definer set search_path='' as $$
begin
  if alvo is distinct from auth.uid() and (not privado.eh_admin() or exists(select 1 from public.perfis where id=alvo and superadmin))
    then raise exception 'Sem permissão para mudar este nome'; end if;
  if length(btrim(coalesce(novo,''))) not between 1 and 60 then raise exception 'Use de 1 a 60 caracteres'; end if;
  update public.perfis set nome = btrim(novo) where id = alvo;
end $$;

create function public.listar_equipe() returns table(id uuid, nome text, email text, aprovado boolean, admin boolean, superadmin boolean)
language sql stable security definer set search_path='' as $$
  select p.id, p.nome,
    case when p.id=auth.uid() or exists(select 1 from public.perfis s where s.id=auth.uid() and s.superadmin) then p.email end,
    p.aprovado, p.admin, p.superadmin
  from public.perfis p where privado.eh_admin() order by p.criado_em
$$;
revoke execute on function public.listar_equipe() from public, anon;
grant execute on function public.listar_equipe() to authenticated;

revoke select on public.perfis from anon, authenticated;
grant select (id, nome, aprovado, admin, superadmin, criado_em) on public.perfis to authenticated;
