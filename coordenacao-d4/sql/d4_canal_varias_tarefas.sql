-- D4 · canal da Joana com VÁRIAS tarefas na mesma conversa — PROPOSTA, NÃO APLICADA. Muda uma linha de estudio_joana._sincronizar.
-- Defeito (V-1 da v4): o parecer era comparado com a última entrega da CONVERSA. Com duas tarefas, a entrega da segunda fazia o parecer
-- certo da primeira virar "revisao" sem veredito. Agora compara com a última entrega da MESMA tarefa. Com uma tarefa só, nada muda.
-- Falha fechada: se o trecho não existir exatamente uma vez, nada muda. Volta: d4_canal_varias_tarefas_volta.sql
do $$ declare d text := pg_get_functiondef('estudio_joana._sincronizar(text)'::regprocedure);
  a text := $a$where e.protocolo = pd.protocolo and e.tipo = 'entrega' order by$a$; b text := $b$where e.protocolo = pd.protocolo and e.tipo = 'entrega' and e.dados->>'tarefa' = r.tarefa order by$b$;
begin
  if position(b in d) > 0 then raise notice 'já aplicado'; return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'NÃO APLICADO: _sincronizar não é a versão esperada (v5.5)'; end if;
  execute replace(d, a, b);
end $$;
