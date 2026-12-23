-- D1 · L-1 — volta de d1_passkey_banco.sql (e da d1_chave_renato gerada). Rodar DEPOIS da volta de quem chama d1_passkey_confere.
begin;
drop function if exists pts_hml.d1_passkey_confere(text, jsonb);
drop function if exists pts_hml.d1_der_rs(bytea);
drop function if exists pts_hml.d1_b64u(text);
drop function if exists pts_hml.d1_p256_confere(numeric, numeric, numeric, numeric, numeric);
drop function if exists pts_hml.d1_p256_soma(numeric[], numeric[]);
drop function if exists pts_hml.d1_p256_dobro(numeric[]);
drop function if exists pts_hml.d1_p256_inv(numeric, numeric);
drop function if exists pts_hml.d1_p256_mod(numeric, numeric);
drop function if exists pts_hml.d1_p256_num(bytea);
drop function if exists pts_hml.d1_p256(text);
drop function if exists pts_hml.d1_chave_renato();
commit;
