-- Rodar depois de banco-02.sql.
grant update(admin) on public.perfis to authenticated;
create function public.excluir_conta(alvo uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if not privado.eh_admin() then raise exception 'Apenas administradores podem excluir contas'; end if;
  if alvo = auth.uid() then raise exception 'Você não pode excluir a própria conta'; end if;
  delete from auth.users where id = alvo;
end $$;
revoke execute on function public.excluir_conta(uuid) from public, anon;
grant execute on function public.excluir_conta(uuid) to authenticated;
