-- C-3 (proposta ao D1, provada só no laboratório do D8): "respondida" passa a ser POR MENSAGEM.
-- Hoje (v1.1): uma mensagem conta como respondida se existir QUALQUER resposta_joana depois dela no protocolo. Com duas mensagens
-- seguidas, a resposta da 1ª (gravada depois da 2ª) faz a 2ª parecer respondida: a função larga a 2ª e ela fica sem resposta (I-05).
-- Agora: vale a resposta ligada à mensagem (dados.responde_a, gravado pela porta do D4 v5.2+ quando a função passa responde_a — C-1);
-- resposta antiga sem responde_a só conta para a ÚLTIMA mensagem do solicitante antes dela (como era antes, sem roubar a anterior).
create or replace function joana_memoria._respondida(p_protocolo text, p_seq bigint) returns boolean language sql stable security definer
  set search_path = joana_memoria, public, pg_temp as $$
  select exists (select 1 from estudio_joana.eventos r where r.protocolo = p_protocolo and r.tipo = 'resposta_joana' and r.seq > p_seq
                   and (r.dados->>'responde_a' = p_seq::text
                        or (r.dados->>'responde_a' is null
                            and not exists (select 1 from estudio_joana.eventos m where m.protocolo = p_protocolo and m.autor = 'solicitante'
                                              and m.seq > p_seq and m.seq < r.seq)))) $$;
-- o 409 do 'contexto' (public.joana_integral) usa a mesma regra: troca só a condição, o resto da função fica igual
do $$ declare d text := pg_get_functiondef('public.joana_integral(text,jsonb)'::regprocedure);
  velho constant text := 'if exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and seq > e.seq and tipo = ''resposta_joana'') then';
  novo constant text := 'if joana_memoria._respondida(pd.protocolo, e.seq) then';
begin
  if position(novo in d) > 0 then return; end if;
  if position(velho in d) = 0 then raise exception 'C-3: a condição do contexto mudou no D1; revisar a correção'; end if;
  execute replace(d, velho, novo);
end $$;
