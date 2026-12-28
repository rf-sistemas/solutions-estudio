-- Volta do texto_sem_registro.sql: a função exatamente como no HML de 27/12 (corpo do pacote do D4, md5 72f70947).
create or replace function estudio_joana._texto_sem_registro(t text) returns text language sql immutable as $$
  select coalesce(nullif(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
           regexp_replace(coalesce(t, ''), E'\r\n?', E'\n', 'g'),
           '^[ \t]*(ENTREGA|PARECER|SESS[ÃA]O|PROTOCOLO|REGISTRO|AUDITORIA|EVENTO|IDEM|HASH|SHA-?256|COMMIT|RAMO|SELO|RECIBO|ASSINATURA)[ \t]*:[^\n]*(\n|$)', '', 'gin'),
           '[ \t]*\(?(com o |no |do |o |pelo |sob o )?protocolo:?[ \t]+DEM-[0-9]{8}-[0-9A-Z]{8}\)?', '', 'gi'),
           '[ \t]*\(?DEM-[0-9]{8}-[0-9A-Z]{8}\)?', '', 'g'),
           '[ \t]*\(?\m([0-9a-f]{64}|[0-9a-f]{40}|evt_[a-z]+_[0-9a-f]{8,}|[a-z]{3}-[0-9a-f]{24})\M\)?', '', 'g'),
           '[ \t]+([.,;:!?])', '\1', 'g'),
           '[ \t]{2,}', ' ', 'g'),
           E'\n{3,}', E'\n\n', 'g'),
           '\(\s*\)', '', 'g')), ''), 'Mensagem registrada.') $$;
