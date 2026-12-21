-- COMUNICACAO-SERVIDOR/1 (D6, 21/12/2026) — PROPOSTA AO D1 E AO D4. NÃO APLICADA.
-- Só leitura, só metadados das mensagens da própria pessoa (auth.uid()): nenhum texto de mensagem, resposta ou erro bruto.
-- Traz o que a rota do D4 não mostra: vínculo exato resposta ↔ mensagem (dados.responde_a do D4 v5.2+; senão, o idem "jin-" do D1), espera até a função começar,
-- tempo do modelo, tentativas e falhas internas (hoje a falha fica só em joana_memoria.rascunhos e a tela vê "sem resposta").
-- O erro sai CLASSIFICADO: o texto bruto do provedor pode trazer pedaço de credencial.
create or replace function public.joana_comunicacao(horas int default 168) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('formato', 'COMUNICACAO-SERVIDOR/1', 'agora', clock_timestamp(), 'mensagens', coalesce(jsonb_agg(m.j order by m.seq), '[]'::jsonb))
  from (
    select e.seq, jsonb_strip_nulls(jsonb_build_object('protocolo', e.protocolo, 'seq', e.seq, 'resposta_seq', r.seq,
        'espera_ms', case when c.tentativas = 1 then round(extract(epoch from c.ultima_em - e.em) * 1000) end,
        'modelo_ms', u.ms_total, 'primeiro_ms', u.ms_primeiro, 'tentativas', c.tentativas,
        'falha', case when d.erro is null then null
                      when d.erro like 'limite de gasto%' then 'limite de gasto atingido'
                      when d.erro ~ '^OpenAI [0-9]{3}' then 'o modelo recusou (' || substring(d.erro from '^OpenAI ([0-9]{3})') || ')'
                      when d.erro like '%não produziu texto%' then 'o modelo não produziu texto'
                      when d.erro ~ '^responder [0-9]{3}' then 'a resposta não foi aceita na gravação'
                      else 'erro na função da Joana' end)) as j
      from estudio_joana.eventos e
      join estudio_joana.pedidos p on p.protocolo = e.protocolo
      left join joana_memoria.chamadas c on c.protocolo = e.protocolo and c.seq_origem = e.seq
      left join joana_memoria.rascunhos d on d.protocolo = e.protocolo and d.seq_origem = e.seq
      left join lateral (select x.ms_total, x.ms_primeiro from joana_memoria.uso x where x.protocolo = e.protocolo and x.seq_origem = e.seq order by x.id desc limit 1) u on true
      left join lateral (select y.seq from estudio_joana.eventos y where y.protocolo = e.protocolo and y.seq > e.seq and y.tipo = 'resposta_joana'
                           and (y.dados->>'responde_a' = e.seq::text or (y.dados->>'responde_a' is null
                             and y.fonte = 'responder:jin-' || left(encode(sha256(convert_to(e.protocolo || '|' || e.seq, 'UTF8')), 'hex'), 24)))
                          order by y.seq limit 1) r on true
     where p.solicitante = auth.uid() and e.autor = 'solicitante' and e.tipo in ('pedido', 'mensagem_solicitante', 'correcao_solicitada')
       and estudio_joana._membro(p.projeto, p.solicitante, 'ver') is null
       and e.em > now() - make_interval(hours => least(greatest(coalesce(horas, 168), 1), 720))
  ) m $$;
revoke all on function public.joana_comunicacao(int) from public, anon;
grant execute on function public.joana_comunicacao(int) to authenticated;
-- Volta: drop function public.joana_comunicacao(int);
