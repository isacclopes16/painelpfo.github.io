-- Instalação aditiva. Tudo pertence ao portal novo. Nenhuma política anterior é alterada.
create schema tv_priv;
revoke all on schema tv_priv from public,anon;
grant usage on schema tv_priv to authenticated,service_role;
create table public.tv_portal_perfis (
 conta uuid primary key,
 nome text not null check(length(trim(nome)) between 1 and 50),
 email text not null unique check(email=lower(trim(email))),
 area text not null check(length(trim(area)) between 1 and 70),
 ativo boolean not null default true, todas boolean not null default false,
 destinos jsonb not null default '{"tvs":[]}' check(jsonb_typeof(destinos->'tvs')='array')
);
alter table public.tv_portal_perfis enable row level security;
revoke all on public.tv_portal_perfis from anon,authenticated,public;
grant select on public.tv_portal_perfis to authenticated;
grant select,insert,update on public.tv_portal_perfis to service_role;
create policy tv_portal_admin on public.tv_portal_perfis for select to authenticated using ((select public.tv_is_admin()));

-- Esta função só é executada pelo titular da sessão autenticada.
create function tv_priv.perfil()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.tv_portal_perfis; meta jsonb; inicio timestamptz;
begin
 if auth.uid() is null then return null; end if;
 if public.tv_is_admin() then
   return jsonb_build_object('admin',true,'todas',true,'dono',exists(select 1 from public.tv_responsavel_video where conta=auth.uid()));
 end if;
 select u.raw_app_meta_data,s.created_at into meta,inicio
 from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=auth.uid() and s.id=nullif(auth.jwt()->>'session_id','')::uuid
   and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
 if not found or meta->>'portal_tv' is distinct from 'pfo' or
   inicio < coalesce((meta->>'tv_reiniciada')::timestamptz,'-infinity') then return null;end if;
 select * into p from public.tv_portal_perfis where conta=auth.uid() and ativo;
 if not found then return null; end if;
 if meta->>'tv_inicial'='true' then return jsonb_build_object('admin',false,'trocar',true); end if;
 return jsonb_build_object('admin',false,'dono',false,'nome',p.nome,'area',p.area,'todas',p.todas,'email',p.email);
end $$;
revoke all on function tv_priv.perfil() from public,anon;
grant execute on function tv_priv.perfil() to authenticated;
create function public.tv_perfil_portal() returns jsonb language sql stable security invoker set search_path=''
 as $$ select tv_priv.perfil() $$;
revoke all on function public.tv_perfil_portal() from public,anon;
grant execute on function public.tv_perfil_portal() to authenticated;

-- Vincular o id da TV e o setor. Reordenar posições não transfere permissão a uma TV substituta.
create view tv_priv.configuradas with (security_invoker=true) as
 select t.id,t.bloco_id as bloco,b.codigo as ref,b.nome as setor,t.posicao,t.nome,
   coalesce(t.visto_em>now()-interval '25 seconds',false) as online,
   jsonb_build_object('id',t.id,'bloco',b.id) as alvo
 from public.tv_telas t join public.tv_blocos b on b.id=t.bloco_id
 where b.grade ~ '^[1-4]x[1-2]$' and t.posicao between 1 and split_part(b.grade,'x',1)::int*split_part(b.grade,'x',2)::int;
grant select on tv_priv.configuradas to service_role;

create function tv_priv.permitidas() returns jsonb
language sql stable security definer set search_path='' as $$
 with me as (select tv_priv.perfil() p)
 select coalesce(jsonb_agg(to_jsonb(t)-'ref'-'alvo' order by t.setor,t.posicao),'[]'::jsonb)
 from tv_priv.configuradas t cross join me
 where auth.uid() is not null and me.p is not null and not (me.p ? 'trocar')
   and (me.p->>'admin'='true' or exists(
    select 1 from public.tv_portal_perfis x where x.conta=auth.uid() and x.ativo
    and (x.todas or x.destinos->'tvs' @> jsonb_build_array(t.alvo))));
$$;
revoke all on function tv_priv.permitidas() from public,anon;
grant execute on function tv_priv.permitidas() to authenticated;
create function public.tv_telas_permitidas() returns jsonb language sql stable security invoker set search_path=''
 as $$ select tv_priv.permitidas() $$;
revoke all on function public.tv_telas_permitidas() from public,anon;
grant execute on function public.tv_telas_permitidas() to authenticated;

-- O serviço de publicação cria o bucket privado tv-slides no primeiro uso.

create table public.tv_comunicados (
 id uuid primary key default gen_random_uuid(),
 autor uuid not null default auth.uid(),
 titulo text not null check(length(btrim(titulo)) between 1 and 100),
 paginas text[] not null check(cardinality(paginas) between 1 and 60 and array_ndims(paginas)=1),
 destinos jsonb not null check(jsonb_typeof(destinos)='array' and jsonb_array_length(destinos) between 1 and 200),
 segundos int not null check(segundos between 3 and 120),
 inicio date not null, fim date not null, check(inicio<=fim),
 ativo boolean not null default true,
 atualizado_em timestamptz not null default now()
);
create index tv_comunicados_autor on public.tv_comunicados(autor);
create index tv_comunicados_ativos on public.tv_comunicados(fim,inicio) where ativo;
alter table public.tv_comunicados enable row level security;
revoke all on public.tv_comunicados from public,anon,authenticated;
grant select,delete on public.tv_comunicados to authenticated;
grant insert(titulo,paginas,destinos,segundos,inicio,fim),update(ativo) on public.tv_comunicados to authenticated;
grant select on public.tv_comunicados to service_role;

create function tv_priv.habilitado() returns boolean language sql stable security invoker set search_path=''
 as $$ select coalesce((tv_priv.perfil() ? 'todas'),false) $$;
revoke all on function tv_priv.habilitado() from public,anon;
grant execute on function tv_priv.habilitado() to authenticated;

-- Não aceitar IDs soltos, destinos antigos, páginas inexistentes ou de outro usuário.
create function tv_priv.envio_valido(ds jsonb, ps text[]) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare permitidas jsonb;
begin
 if auth.uid() is null or not tv_priv.habilitado() or ds is null or ps is null then return false;end if;
 select jsonb_agg(jsonb_build_object('id',t->'id','bloco',t->'bloco')) into permitidas
 from jsonb_array_elements(tv_priv.permitidas()) t;
 if permitidas is null or not (permitidas @> ds) or
    exists(select from jsonb_array_elements(ds) d where not (permitidas @> jsonb_build_array(d))
      or d->'bloco' is null or d->'id' is null)
    or jsonb_array_length(ds)<>(select count(distinct (d->>'id')) from jsonb_array_elements(ds) d) then return false; end if;
 return cardinality(ps)=(select count(*) from storage.objects o
   where o.bucket_id='tv-slides' and o.name=any(ps) and o.name ~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}\.webp$'));
end $$;
revoke all on function tv_priv.envio_valido(jsonb,text[]) from public,anon;
grant execute on function tv_priv.envio_valido(jsonb,text[]) to authenticated;

create policy tv_envios_ler on public.tv_comunicados for select to authenticated using (
 (select public.tv_is_admin()) or (autor=(select auth.uid()) and (select tv_priv.habilitado())));
create policy tv_envios_criar on public.tv_comunicados for insert to authenticated with check (
 autor=(select auth.uid()) and tv_priv.envio_valido(destinos,paginas));
create policy tv_envios_pausar on public.tv_comunicados for update to authenticated using (
 (select public.tv_is_admin()) or (autor=(select auth.uid()) and (select tv_priv.habilitado()))) with check (
 (select public.tv_is_admin()) or (autor=(select auth.uid()) and (not ativo or tv_priv.envio_valido(destinos,paginas))));
create policy tv_envios_remover on public.tv_comunicados for delete to authenticated using (
 (select public.tv_is_admin()) or (autor=(select auth.uid()) and (select tv_priv.habilitado())));

create trigger tv_envio_data before update on public.tv_comunicados for each row execute function public.tv_tocar_atualizado();

-- Restrito ao servidor. A prévia de um bloco inteiro exige sessão administrativa na função de borda.
create view tv_priv.autores_admin as
 select u.id from auth.users u join public.tv_admins a on lower(a.email)=lower(u.email)
 where u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now());
revoke all on tv_priv.autores_admin from public,anon,authenticated;
grant select on tv_priv.autores_admin to service_role;
create function public.tv_programacao_portal(p_codigo text,p_previa text)
returns table(id uuid,posicao int,paginas text[],segundos int,atualizado_em timestamptz,inicio date,fim date,bloco int)
language sql stable security invoker set search_path='' as $$
 select c.id,t.posicao,c.paginas,c.segundos,c.atualizado_em,c.inicio,c.fim,t.bloco
 from tv_priv.configuradas t
 join public.tv_telas tela on tela.id=t.id
 join public.tv_comunicados c on c.destinos @> jsonb_build_array(t.alvo)
 left join public.tv_portal_perfis p on p.conta=c.autor
 where c.ativo and (now() at time zone 'America/Sao_Paulo')::date between c.inicio and c.fim
 and ((p_codigo is not null and tela.codigo=p_codigo) or (p_previa is not null and t.ref=p_previa))
 and ((p.ativo and (p.todas or p.destinos->'tvs' @> jsonb_build_array(t.alvo))) or
     exists(select 1 from tv_priv.autores_admin a where a.id=c.autor))
 order by c.atualizado_em desc,c.id,t.posicao;
$$;
revoke all on function public.tv_programacao_portal(text,text) from public,anon,authenticated;
grant execute on function public.tv_programacao_portal(text,text) to service_role;
