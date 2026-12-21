-- Maestro fase 3 · trava da linha ENTREGA na conclusão de "executar" (D1, 21/12/2026). PROPOSTA — NÃO APLICADA NO HML.
-- O lugar da trava é a op 'fase' de public.pts_central (dono: D4/Central). Este arquivo traz só a função pura de conferência,
-- com as MESMAS regras do entrega.mjs (paridade provada no teste ciclo.test.mjs, CT-9), e o trecho a encaixar (comentado no fim).
-- Regras: E-1 linha presente · E-2 uma só entrega (linhas iguais repetidas valem) · E-3 nenhuma linha "ENTREGA:" malformada ·
--         E-4 repositório na lista do escopo e de classe 'execucao' · E-5 ramo não protegido (glob com *) ·
--         E-6 ramo = entrega/<código da ordem> (FS-5 do parecer D3 sobre 63a50e3). Retorna NULL se ok; senão o motivo.
--         (E-7, commit = ponta do ramo, exige o git: fica na V-6 do D4 / no Maestro com evidência; o banco não alcança o GitHub.)
create or replace function pts_hml.d1_entrega_motivo(p_detalhe text, p_escopo jsonb, p_ordem text)
returns text language plpgsql immutable as $$
declare l text; boas text[] := '{}'; ruins int := 0; m text[]; e text[]; rep jsonb; p text; quase int := 0;
begin
  foreach l in array regexp_split_to_array(coalesce(p_detalhe, ''), E'\r?\n') loop
    if l ~* '^[ \t]*ENTREGA[ \t]*:' then
      quase := quase + 1;
      m := case when octet_length(l) = char_length(l) and l !~ '[\x01-\x08\x0a-\x1f\x7f]'   -- só ASCII imprimível e tabulação (paridade com o JS)
                then regexp_match(l, '^[ \t]*ENTREGA:[ \t]*repo=([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)[ \t]+ramo=([^ \t]+)[ \t]+commit=([0-9a-f]{40})[ \t]*$') end;
      if m is null then ruins := ruins + 1; else boas := boas || (m[1] || ' ' || m[2] || ' ' || m[3]); e := m; end if;
    end if;
  end loop;
  if quase = 0 then return 'E-1 sem a linha ENTREGA: repo=<dono/nome> ramo=<ramo> commit=<sha40>'; end if;
  if ruins > 0 then return 'E-3 linha ENTREGA malformada'; end if;
  if (select count(distinct x) from unnest(boas) x) > 1 then return 'E-2 mais de uma entrega diferente: ambígua'; end if;
  if p_escopo is null then return 'E-4 sem o escopo do Registro'; end if;
  rep := p_escopo->'repositorios'->e[1];
  if rep is null then return 'E-4 repositório ' || e[1] || ' fora do escopo'; end if;
  if coalesce(rep->>'classe', '') <> 'execucao' then return 'E-4 repositório ' || e[1] || ' não é de execução'; end if;
  for p in select jsonb_array_elements_text(coalesce(rep->'ramos_protegidos', '[]'::jsonb)) loop
    if e[2] ~ ('^' || replace(regexp_replace(p, '([.+^${}()|\[\]\\])', '\\\1', 'g'), '*', '.*') || '$') then return 'E-5 ramo ' || e[2] || ' protegido em ' || e[1]; end if;
  end loop;
  if p_ordem is null then return 'E-6 sem o código da ordem para conferir o ramo'; end if;
  if e[2] <> 'entrega/' || lower(p_ordem) then return 'E-6 ramo ' || e[2] || ' não é o da ordem'; end if;
  return null;
end $$;
comment on function pts_hml.d1_entrega_motivo(text, jsonb, text) is 'PROPOSTA D1 21/12: motivo da recusa da linha ENTREGA (NULL = ok). Mesmas regras do protocolo/maestro/ciclo/entrega.mjs.';
-- Trecho a encaixar na op 'fase' de public.pts_central, logo depois de conferir que a ordem não está encerrada (decisão do D4/Renato):
--   if p->>'fase' = 'conclusao' and o.tipo = 'executar' then
--     declare mot text := pts_hml.d1_entrega_motivo(p->>'detalhe', (pts_hml.cfg('registro_escopo'))::jsonb, o.ordem_id);
--     begin if mot is not null then return jsonb_build_object('status',422,'erro','conclusão sem ENTREGA válida: ' || mot); end if; end;
--   end if;
-- (o escopo entraria em pts_hml.config 'registro_escopo', copiado do escopo.json do Registro por commit revisado)
