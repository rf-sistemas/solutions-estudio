-- D7 · PROPOSTA, NÃO APLICADA. Horário de dia inteiro (00:00 a 24:00) sem parada na meia-noite. Precisa do aceite do D4, dono da função.
-- Hoje 00:00 a 24:00 já é aceito pela tabela, mas a janela "fecha" toda meia-noite, e nada é acionado nos 25 min finais do dia (central_validade_min_min).
-- Só esse caso muda. Qualquer outro horário segue o texto do D4, sem alteração. Depois de d4_acionamento.sql; volta: dia_inteiro_volta.sql
begin;
do $$ declare h text; begin
  select md5(prosrc) into h from pg_proc where oid = to_regprocedure('pts_hml.d4_ac_janela(pts_hml.d4_ac_perfis,timestamptz)');
  if h is null then raise exception 'PARAR: falta d4_acionamento.sql'; end if;
  if h = '993a8487788e52655a7e4de694243e7b' then raise exception 'PARAR: dia_inteiro.sql já aplicado'; end if;
  if h <> '56d85f7acbfee242559d24d6ff8f5644' then raise exception 'PARAR: d4_ac_janela mudou no D4; refazer sobre a versão nova'; end if;
end $$;
create or replace function pts_hml.d4_ac_janela(p pts_hml.d4_ac_perfis, p_agora timestamptz) returns timestamptz
language plpgsql stable set search_path = pts_hml, pg_temp as $$
declare l timestamp := p_agora at time zone p.fuso; d date := l::date; h time := l::time; dia int := extract(isodow from l); ontem int := extract(isodow from l - interval '1 day'); n int := 1;
begin
  if p.hora_ini = time '00:00' and p.hora_fim = time '24:00' then   -- D7: dia inteiro. O fim só chega na meia-noite que antecede um dia não permitido
    if not dia = any(p.dias) then return null; end if;
    while n < 7 and extract(isodow from d + n)::int = any(p.dias) loop n := n + 1; end loop;
    return (d + n)::timestamp at time zone p.fuso;
  end if;
  if p.hora_ini = p.hora_fim then return null; end if;
  if p.hora_ini < p.hora_fim then
    return case when dia = any(p.dias) and h >= p.hora_ini and h < p.hora_fim then (d + p.hora_fim) at time zone p.fuso end;
  end if;
  if dia = any(p.dias) and h >= p.hora_ini then return ((d + 1) + p.hora_fim) at time zone p.fuso; end if;
  if ontem = any(p.dias) and h < p.hora_fim then return (d + p.hora_fim) at time zone p.fuso; end if;
  return null;
end $$;
revoke all on function pts_hml.d4_ac_janela(pts_hml.d4_ac_perfis, timestamptz) from public, anon, authenticated;
commit;
