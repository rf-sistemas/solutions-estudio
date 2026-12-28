-- ORD-20261227-7N61AYDE · LABORATÓRIO. Não aplicar no HML sem parecer do D3 e procedimento autorizado.
-- Trechos que descrevem o trabalho ou limitam a segurança deixam de contar como condição. Igual a neutro.mjs (paridade: testes/paridade.mjs).
-- Base: _enc_condicao do HML de 27/12 (sql-leitura do material). Para se a base mudou.
do $b$ begin
  if md5((select prosrc from pg_proc where oid = 'joana_memoria._enc_condicao(text)'::regprocedure)) <> md5($c$
  select joana_memoria._enc_norm(t) ~ '\y(?:aprov\w*|aval|autoriz\w*|liber\w*|aguard\w*|esperando|anuenci\w*|permiss\w*|concord\w*|consenti\w*|valid(?!ade|os?\y)\w*|depend(?!ent|enc)\w*|de acordo(?! com\y)|sinal verde|a espera d[aeo]s?|(?:o|um|com|seu|meu|dar|d[eo]) ok|ok d[aeo]s?|pendente d[aeo]s?|se|caso|mediante|desde que|contanto que|condicionad\w*|sujeit[oa]s? a|a menos que|assim que|(?:so|somente|apenas) (?:quando|depois|apos))\y|(?:^|[.!;:,\n]) ?(?:falta(?:m|ndo)?|quando|depois|apos|antes|enquanto)\y' $c$) then
    raise exception 'PARAR: _enc_condicao não é a base conferida'; end if;
end $b$;

create or replace function joana_memoria._enc_neutro(n text) returns text language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $f$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(n, ''),
    '\y(?:apos (?:a |sua )?|depois d[ae] (?:sua )?)(?:entrega|conclusao)(?: d[ao] d1)?,? (?:(?:ao|para o|pro|pra o) d3|para (?:a )?auditoria)\y', ' ', 'g'),
    '\ysem (?:ultrapassar|exceder|extrapolar|violar|ferir|desrespeitar|contrariar) (?:as |os |a |o )?(?:autorizacoes|autorizacao|permissoes|permissao|aprovacoes|aprovacao)(?: (?:assinadas?|vigentes?|concedidas?|dadas?|existentes?))?\y', ' ', 'g'),
    '\y(?:o|do|no|com o) que depende d[ae] minha (?:assinatura|autorizacao|aprovacao)(?: (?:ou|e) (?:d[ae] )?(?:minha )?(?:assinatura|autorizacao|aprovacao))?(?! (?:d[aeo]s?|pel[ao]s?)\y)\y', ' ', 'g'),
    '(^|[.!;:,\n] ?)(?:validar|valide|validem)(?: (?:tudo|isso|a entrega|o resultado))? (?:em|no) laboratorio\y', '\1 ', 'g'),
    ' {2,}', ' ', 'g') $f$;

create or replace function joana_memoria._enc_condicao(t text) returns boolean language sql immutable set search_path to 'pg_catalog', 'pg_temp' as $c$
  select joana_memoria._enc_neutro(joana_memoria._enc_norm(t)) ~ '\y(?:aprov\w*|aval|autoriz\w*|liber\w*|aguard\w*|esperando|anuenci\w*|permiss\w*|concord\w*|consenti\w*|valid(?!ade|os?\y)\w*|depend(?!ent|enc)\w*|de acordo(?! com\y)|sinal verde|a espera d[aeo]s?|(?:o|um|com|seu|meu|dar|d[eo]) ok|ok d[aeo]s?|pendente d[aeo]s?|se|caso|mediante|desde que|contanto que|condicionad\w*|sujeit[oa]s? a|a menos que|assim que|(?:so|somente|apenas) (?:quando|depois|apos))\y|(?:^|[.!;:,\n]) ?(?:falta(?:m|ndo)?|quando|depois|apos|antes|enquanto)\y' $c$;
revoke all on function joana_memoria._enc_neutro(text) from public, anon, authenticated;
