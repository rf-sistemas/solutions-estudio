-- D4 · Demanda 20 · PASSO 4 (I-3/M-3 e B-3) — decisões NOMINAIS do Renato. Edite só o e-mail do login dele no Estúdio.
-- Sem esta linha, NINGUÉM consegue criar pedido (403 "cadastro ausente"): é o bloqueio por padrão.
select public.estudio_joana('autorizar_acesso', jsonb_build_object('humano', 'renato.couto', 'projeto', 'teste', 'papel', 'dono',
  'pessoa', (select id from auth.users where email = '<E-MAIL DO LOGIN DO RENATO NO ESTÚDIO>')));
-- B-3 (opcional): ciência de que imagem, áudio, transcrição e textos do projeto 'teste' vão à Joana (ChatGPT, provedor externo).
-- Sem ela, a Joana vê que o anexo existe (nome, tipo, tamanho) mas NÃO recebe o conteúdo (412). Ditado do D6: manter DESLIGADO.
-- select public.estudio_joana('registrar_ciencia', '{"humano":"renato.couto","projeto":"teste"}');
-- conferir
select projeto, papel, autorizado_por, em from estudio_joana.acessos where revogado_em is null;
select projeto, escopo, em from estudio_joana.ciencias where revogada_em is null;
-- Volta: select public.estudio_joana('revogar_acesso', jsonb_build_object('humano','renato.couto','projeto','teste','pessoa', <uuid>));
--        select public.estudio_joana('revogar_ciencia', '{"humano":"renato.couto","projeto":"teste"}');
