-- D4 · Demanda 20 · v5.1 — EVOLUÇÃO v4 → v5, PASSO 2: só LEITURA (SELECT), logo depois de aplicar a v5.
select 'contrato do canal continua estudio_joana/4 (a guarda do Motor implantada não muda)' as conferencia,
       (public.estudio_joana('versao', '{}'::jsonb))->>'contrato' = 'estudio_joana/4' as ok;
select 'C-2 presente' as conferencia, (public.estudio_joana('versao', '{}'::jsonb))->>'aprovacoes' = 'estudio_joana.aprovacoes/1' as ok;
select 'cadeia de eventos íntegra' as conferencia, (public.estudio_joana('conferir_cadeia', '{}'::jsonb))->>'ok' = 'true' as ok;
select 'pedidos (igual ao passo 0)' as conferencia, count(*) as n from estudio_joana.pedidos;
select 'eventos (igual ao passo 0)' as conferencia, count(*) as n from estudio_joana.eventos;
select 'aprovações visuais (0 até o passo 8 do roteiro da 1ª utilização)' as conferencia, count(*) as n from estudio_joana.aprovacoes_visuais;
select 'só o service_role executa a porta' as conferencia, r.rolname, has_function_privilege(r.rolname, 'public.estudio_joana(text, jsonb)', 'execute') as executa
  from pg_roles r where r.rolname in ('anon', 'authenticated', 'service_role') order by 2;
