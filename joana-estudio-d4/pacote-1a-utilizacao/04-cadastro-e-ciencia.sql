-- D4 · Demanda 20 · PASSO 4 (I-3/M-3, B-3 e, na v4, B-1) — decisões NOMINAIS do Renato.
-- v4 (B-1): o cadastro e a ciência NÃO aceitam mais o texto "renato.couto": exigem o corpo ESTUDIO-CADASTRO/1 assinado pela passkey do
-- Renato (vale 10 minutos, uma vez só), e a rota confere a assinatura com a chave fixada a cada pedido.
-- Sem esta linha, NINGUÉM consegue criar pedido (403 "cadastro ausente"): é o bloqueio por padrão.

-- 4a. Descobrir o uuid do login do Renato no Estúdio (edite só o e-mail; o e-mail não vai a lugar nenhum além deste SELECT)
select id from auth.users where email = '<E-MAIL DO LOGIN DO RENATO NO ESTÚDIO>';

-- 4b. Abrir a tela de assinatura publicada (passo 2a do ROTEIRO): joana-estudio-d4/assinatura/assinar-estudio.html
--     "Cadastro individual" · projeto teste · pessoa = uuid do 4a · papel dono → "Montar" → conferir → "Assinar com a passkey".
--     Colar AQUI a linha que a tela devolve, exatamente como veio (começa com select public.estudio_joana('autorizar_acesso', …):
-- <LINHA ASSINADA DO CADASTRO>

-- 4c. B-3 (opcional; C-3 do D3 pede DESLIGADA na 1ª vez): ciência de que imagem, áudio, transcrição e textos do projeto 'teste' vão à
--     Joana (ChatGPT, provedor externo). Mesma tela, "Ciência". Sem ela, a Joana vê que o anexo existe mas NÃO recebe o conteúdo (412).
--     Ditado do D6: manter DESLIGADO.
-- <LINHA ASSINADA DA CIÊNCIA (opcional)>

-- conferir
select projeto, papel, autorizado_por, em, left(corpo, 40) corpo from estudio_joana.acessos where revogado_em is null;
select projeto, escopo, em from estudio_joana.ciencias where revogada_em is null;
-- Volta (sem passkey: só reduz acesso):
--        select public.estudio_joana('revogar_acesso', jsonb_build_object('humano','renato.couto','projeto','teste','pessoa', <uuid>));
--        select public.estudio_joana('revogar_ciencia', '{"humano":"renato.couto","projeto":"teste"}');
