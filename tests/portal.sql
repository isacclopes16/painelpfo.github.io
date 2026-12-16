-- Consulta somente de leitura. edicao_perfil, forjar_autor e lista_anon devem ser falsos.
select
 has_column_privilege('authenticated','public.tv_portal_perfis','todas','update') as edicao_perfil,
 has_column_privilege('authenticated','public.tv_comunicados','ativo','update') as pausa_rls,
 has_column_privilege('authenticated','public.tv_comunicados','autor','insert') as forjar_autor,
 has_function_privilege('anon','public.tv_programacao_portal(text,text)','execute') as lista_anon,
 has_function_privilege('authenticated','public.tv_telas_permitidas()','execute') as consulta,
 (select count(*) from tv_priv.configuradas) as configuradas,
 (select count(*) from public.tv_programacao_portal(null,null)) as exposto,
 (select count(*) from pg_policies where tablename='tv_comunicados') as regras;
