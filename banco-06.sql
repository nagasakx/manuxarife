-- Rodar depois de banco-05.sql. Todos os usuários aprovados veem a equipe.
create or replace function public.listar_equipe() returns table(id uuid, nome text, email text, aprovado boolean, admin boolean, superadmin boolean)
language sql stable security definer set search_path='' as $$
  select p.id, p.nome,
    case when p.id=auth.uid() or exists(select 1 from public.perfis s where s.id=auth.uid() and s.superadmin) then p.email end,
    p.aprovado, p.admin, p.superadmin
  from public.perfis p
  where privado.aprovado() and (p.aprovado or privado.eh_admin()) order by p.criado_em
$$;
