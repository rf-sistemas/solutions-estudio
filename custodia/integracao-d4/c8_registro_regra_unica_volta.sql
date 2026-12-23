-- Volta da proposta do D1 ao D4 (registro e trava pela regra única). Antes da volta do D1. Nada gravado se perde.
begin;
drop trigger if exists d4_c8_trava on pts_hml.eventos;
drop function if exists pts_hml.d4_c8_trava();
drop function if exists pts_hml.d4_c8_registrar(text);
drop function if exists pts_hml.d4_c8_motivo(text, text);
commit;
