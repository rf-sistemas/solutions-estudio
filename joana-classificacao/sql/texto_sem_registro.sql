-- ORD-20261227-7N61AYDE · LABORATÓRIO. A resposta definitiva da Joana ("Registro: NÃO encaminhado. Motivo: …") aparecia na tela como "Mensagem registrada.":
-- a projeção apagava a LINHA INTEIRA que começa com "Registro:". Agora, quando a linha é o RESULTADO da Joana nativa (os recibos que a função escreve:
-- "NÃO encaminhado", "nada foi…", "tarefa …", "missão …", "janela …", "suspensão …" etc.), sai só o rótulo e fica o resultado. Outra linha "Registro:"
-- (ex.: "Registro: auditoria interna", contrato v5.5 do D4, teste A02) continua saindo inteira. Protocolo, hashes e ids continuam saindo.
-- "Mensagem registrada." só quando não sobra nada legível (ex.: texto que era só "PROTOCOLO: DEM-…"). O texto gravado na cadeia não muda.
-- Base: estudio_joana._texto_sem_registro do HML de 27/12 (md5 do corpo 72f7094730b46f9313410e7f80b04ff0). Para se a base mudou.
do $b$ begin
  if md5((select prosrc from pg_proc where oid = 'estudio_joana._texto_sem_registro(text)'::regprocedure)) <> '72f7094730b46f9313410e7f80b04ff0' then
    raise exception 'PARAR: _texto_sem_registro não é a base conferida'; end if;
end $b$;
create or replace function estudio_joana._texto_sem_registro(t text) returns text language sql immutable as $$
  select coalesce(nullif(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
           regexp_replace(coalesce(t, ''), E'\r\n?', E'\n', 'g'),
           '^[ \t]*REGISTRO[ \t]*:[ \t]*(?=(?:n[ÃãAa]o |nada |nenhum|tarefa |pedido|miss[ÃãAa]o |a miss[ÃãAa]o |a situa[ÇçCc][ÃãAa]o |suspens[ÃãAa]o |encaminhamento |cancelamento |comando de janela |janela |a janela |a ordem |delega[ÇçCc][ÃãAa]o ))', '', 'gin'),
           '^[ \t]*(ENTREGA|PARECER|SESS[ÃA]O|PROTOCOLO|REGISTRO|AUDITORIA|EVENTO|IDEM|HASH|SHA-?256|COMMIT|RAMO|SELO|RECIBO|ASSINATURA)[ \t]*:[^\n]*(\n|$)', '', 'gin'),
           '[ \t]*\(?(com o |no |do |o |pelo |sob o )?protocolo:?[ \t]+DEM-[0-9]{8}-[0-9A-Z]{8}\)?', '', 'gi'),
           '[ \t]*\(?DEM-[0-9]{8}-[0-9A-Z]{8}\)?', '', 'g'),
           '[ \t]*\(?\m([0-9a-f]{64}|[0-9a-f]{40}|evt_[a-z]+_[0-9a-f]{8,}|[a-z]{3}-[0-9a-f]{24})\M\)?', '', 'g'),
           '[ \t]+([.,;:!?])', '\1', 'g'),
           '[ \t]{2,}', ' ', 'g'),
           E'\n{3,}', E'\n\n', 'g'),
           '\(\s*\)', '', 'g')), ''), 'Mensagem registrada.') $$;
