-- Rodar depois de banco-03.sql.
create function public.definir_nome(alvo uuid, novo text) returns void language plpgsql security definer set search_path='' as $$
begin
  if alvo is distinct from auth.uid() and not privado.eh_admin() then raise exception 'Sem permissão para mudar este nome'; end if;
  if length(btrim(coalesce(novo,''))) not between 1 and 60 then raise exception 'Use de 1 a 60 caracteres'; end if;
  update public.perfis set nome = btrim(novo) where id = alvo;
end $$;
revoke execute on function public.definir_nome(uuid,text) from public, anon;
grant execute on function public.definir_nome(uuid,text) to authenticated;
