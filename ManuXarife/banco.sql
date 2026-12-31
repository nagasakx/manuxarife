create table perfis(id uuid primary key references auth.users on delete cascade, nome text, aprovado boolean not null default false);
create table equipamentos(codigo text primary key);
create table referencias(codigo text primary key, descricao text not null);
create table componentes(pai text references equipamentos on delete cascade, filho text, qtd int not null default 1 check(qtd>0), primary key(pai,filho));
create function novo_perfil() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into perfis(id,nome) values(new.id,new.raw_user_meta_data->>'nome'); return new; end $$;
create trigger ao_cadastrar after insert on auth.users for each row execute function novo_perfil();
create function aprovado() returns boolean language sql security definer set search_path=public as
$$ select coalesce((select aprovado from perfis where id=auth.uid()),false) $$;
alter table perfis enable row level security;
create policy ver_proprio on perfis for select using(id=auth.uid());
alter table equipamentos enable row level security;
create policy equipe on equipamentos for all to authenticated using(aprovado()) with check(aprovado());
grant select,insert,update,delete on equipamentos to authenticated;
alter table referencias enable row level security;
create policy equipe on referencias for all to authenticated using(aprovado()) with check(aprovado());
grant select,insert,update,delete on referencias to authenticated;
alter table componentes enable row level security;
create policy equipe on componentes for all to authenticated using(aprovado()) with check(aprovado());
grant select,insert,update,delete on componentes to authenticated;
grant select on perfis to authenticated;
