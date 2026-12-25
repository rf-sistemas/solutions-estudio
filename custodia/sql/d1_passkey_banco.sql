-- D1 · L-1 — a passkey do Renato conferida DENTRO do banco (WebAuthn ES256 / P-256). LABORATÓRIO: nada aplicado no HML.
-- Por quê: o banco não conferia ECDSA, então quem tem a chave de serviço gravava uma autorização ou um complemento falso e a porta direta da
-- Central (emitir/acionar) e o reacionamento passavam (LM-04, LM-05). Com esta função, toda rota que lê o que o Renato assinou
-- (d4_co_limites → d4_co_vigencia / d4_co_saldo / d4_co_bloqueio) recusa assinatura que não confere, ANTES de emitir ou acionar.
-- A chave pública NÃO vem de tabela: vem de pts_hml.d1_chave_renato(), gerada por custodia/sql/gerar-chave-banco.mjs a partir do
-- custodia/renato-passkey.json do GitHub. Só o dono das funções (migração) troca essa chave; a chave de serviço não troca.
-- Confere o mesmo que custodia/conferir.mjs → conferir(): credencial, tipo webauthn.get, origem, desafio = SHA-256(corpo) em base64url,
-- rpId, presença e verificação do usuário, e a assinatura ECDSA P-256 sobre autenticador ‖ SHA-256(cliente).
-- Só dados públicos entram na conta (chave pública, corpo e assinatura): não há segredo, então tempo de execução não vaza nada.
-- Pré-requisito: d1_chave_renato() já criada (gerar-chave-banco.mjs). Volta: d1_passkey_banco_volta.sql.
begin;

create or replace function pts_hml.d1_p256(p_nome text) returns numeric language sql immutable parallel safe as $$
  select case p_nome
    when 'p'  then 115792089210356248762697446949407573530086143415290314195533631308867097853951
    when 'n'  then 115792089210356248762697446949407573529996955224135760342422259061068512044369
    when 'b'  then 41058363725152142129326129780047268409114441015993725554835256314039467401291
    when 'gx' then 48439561293906451759052585252797914202762949526041747995844080717082404635286
    when 'gy' then 36134250956749795798585127919587881956611106672985015071877198253568414405109 end $$;

create or replace function pts_hml.d1_p256_num(p bytea) returns numeric language plpgsql immutable strict parallel safe as $$
declare v numeric := 0; begin
  for i in 0 .. length(p) - 1 loop v := v * 256 + get_byte(p, i); end loop; return v; end $$;

create or replace function pts_hml.d1_p256_mod(x numeric, m numeric) returns numeric language sql immutable strict parallel safe as $$
  select case when r < 0 then r + m else r end from (select mod(x, m) r) q $$;

-- inverso modular (Euclides estendido); m primo e 0 < a < m
create or replace function pts_hml.d1_p256_inv(a numeric, m numeric) returns numeric language plpgsql immutable strict parallel safe as $$
declare r0 numeric := m; r1 numeric := pts_hml.d1_p256_mod(a, m); t0 numeric := 0; t1 numeric := 1; q numeric; x numeric; begin
  if r1 = 0 then raise exception 'P-256: inverso de zero'; end if;
  while r1 <> 0 loop q := div(r0, r1); x := r0 - q * r1; r0 := r1; r1 := x; x := t0 - q * t1; t0 := t1; t1 := x; end loop;
  if r0 <> 1 then raise exception 'P-256: sem inverso'; end if;
  return pts_hml.d1_p256_mod(t0, m); end $$;

-- pontos em coordenadas jacobianas {X,Y,Z}; Z = 0 é o ponto no infinito. a = -3.
create or replace function pts_hml.d1_p256_dobro(pt numeric[]) returns numeric[] language plpgsql immutable strict parallel safe as $$
declare p numeric := pts_hml.d1_p256('p'); dl numeric; gm numeric; bt numeric; al numeric; x3 numeric; begin
  if pt[3] = 0 or pt[2] = 0 then return array[1, 1, 0]::numeric[]; end if;
  dl := mod(pt[3] * pt[3], p); gm := mod(pt[2] * pt[2], p); bt := mod(pt[1] * gm, p);
  al := pts_hml.d1_p256_mod(3 * (pt[1] - dl) * (pt[1] + dl), p);
  x3 := pts_hml.d1_p256_mod(al * al - 8 * bt, p);
  return array[x3,
    pts_hml.d1_p256_mod(al * (4 * bt - x3) - 8 * mod(gm * gm, p), p),
    pts_hml.d1_p256_mod((pt[2] + pt[3]) * (pt[2] + pt[3]) - gm - dl, p)]; end $$;

create or replace function pts_hml.d1_p256_soma(a numeric[], b numeric[]) returns numeric[] language plpgsql immutable strict parallel safe as $$
declare p numeric := pts_hml.d1_p256('p'); z1 numeric; z2 numeric; u1 numeric; u2 numeric; s1 numeric; s2 numeric; h numeric; r numeric; hh numeric; hhh numeric; v numeric; x3 numeric; begin
  if a[3] = 0 then return b; end if; if b[3] = 0 then return a; end if;
  z1 := mod(a[3] * a[3], p); z2 := mod(b[3] * b[3], p);
  u1 := mod(a[1] * z2, p); u2 := mod(b[1] * z1, p);
  s1 := mod(a[2] * b[3] % p * z2, p); s2 := mod(b[2] * a[3] % p * z1, p);
  h := pts_hml.d1_p256_mod(u2 - u1, p); r := pts_hml.d1_p256_mod(s2 - s1, p);
  if h = 0 then if r = 0 then return pts_hml.d1_p256_dobro(a); end if; return array[1, 1, 0]::numeric[]; end if;
  hh := mod(h * h, p); hhh := mod(h * hh, p); v := mod(u1 * hh, p);
  x3 := pts_hml.d1_p256_mod(r * r - hhh - 2 * v, p);
  return array[x3, pts_hml.d1_p256_mod(r * (v - x3) - s1 * hhh, p), mod(a[3] * b[3] % p * h, p)]; end $$;

-- ECDSA P-256: confere (r, s) sobre o resumo e (já SHA-256) com a chave pública (qx, qy). Truque de Shamir: u1·G + u2·Q.
create or replace function pts_hml.d1_p256_confere(e numeric, r numeric, s numeric, qx numeric, qy numeric) returns boolean language plpgsql immutable strict parallel safe as $$
declare p numeric := pts_hml.d1_p256('p'); n numeric := pts_hml.d1_p256('n'); w numeric; u1 numeric; u2 numeric;
  g numeric[]; q numeric[]; gq numeric[]; acc numeric[] := array[1, 1, 0]::numeric[]; b1 int[]; b2 int[]; zi numeric; begin
  if r < 1 or r >= n or s < 1 or s >= n then return false; end if;
  if qx < 0 or qx >= p or qy < 0 or qy >= p or pts_hml.d1_p256_mod(qy * qy - (qx * qx * qx - 3 * qx + pts_hml.d1_p256('b')), p) <> 0 then return false; end if;
  w := pts_hml.d1_p256_inv(s, n); u1 := mod(mod(e, n) * w, n); u2 := mod(r * w, n);
  g := array[pts_hml.d1_p256('gx'), pts_hml.d1_p256('gy'), 1]; q := array[qx, qy, 1]; gq := pts_hml.d1_p256_soma(g, q);
  b1 := array_fill(0, array[256]); b2 := array_fill(0, array[256]);
  for i in 1 .. 256 loop b1[i] := mod(u1, 2)::int; u1 := div(u1, 2); b2[i] := mod(u2, 2)::int; u2 := div(u2, 2); end loop;
  for i in reverse 256 .. 1 loop
    acc := pts_hml.d1_p256_dobro(acc);
    if b1[i] = 1 and b2[i] = 1 then acc := pts_hml.d1_p256_soma(acc, gq);
    elsif b1[i] = 1 then acc := pts_hml.d1_p256_soma(acc, g);
    elsif b2[i] = 1 then acc := pts_hml.d1_p256_soma(acc, q); end if;
  end loop;
  if acc[3] = 0 then return false; end if;
  zi := pts_hml.d1_p256_inv(acc[3], p);
  return mod(mod(acc[1] * zi % p * zi, p), n) = r; end $$;

create or replace function pts_hml.d1_b64u(p text) returns bytea language sql immutable strict parallel safe as $$
  select decode(rpad(translate(p, '-_', '+/'), (length(p) + 3) / 4 * 4, '='), 'base64') $$;

-- (r, s) de uma assinatura DER: 30 L 02 Lr r 02 Ls s (comprimentos curtos, como o WebAuthn produz)
create or replace function pts_hml.d1_der_rs(d bytea) returns numeric[] language plpgsql immutable strict parallel safe as $$
declare lr int; ls int; begin
  if length(d) < 8 or get_byte(d, 0) <> 48 or get_byte(d, 1) <> length(d) - 2 or get_byte(d, 2) <> 2 then return null; end if;
  lr := get_byte(d, 3); if lr < 1 or lr > 33 or 4 + lr + 2 > length(d) or get_byte(d, 4 + lr) <> 2 then return null; end if;
  ls := get_byte(d, 5 + lr); if ls < 1 or ls > 33 or 6 + lr + ls <> length(d) then return null; end if;
  return array[pts_hml.d1_p256_num(substring(d from 5 for lr)), pts_hml.d1_p256_num(substring(d from 7 + lr for ls))]; end $$;

-- null = confere; senão, o motivo (mesmos textos do conferir.mjs)
create or replace function pts_hml.d1_passkey_confere(p_corpo text, a jsonb) returns text
language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare k jsonb := pts_hml.d1_chave_renato(); cli bytea; cd jsonb; aut bytea; rs numeric[]; desafio text; begin
  if p_corpo is null or a is null or jsonb_typeof(a) <> 'object' then return 'sem assinatura da passkey'; end if;
  -- campo ausente vira NULL, e comparação com NULL não recusa: sem os quatro campos em texto não há assinatura
  if exists (select 1 from unnest(array['credencial','autenticador','cliente','assinatura']) c where jsonb_typeof(a->c) is distinct from 'string') then return 'assinatura incompleta'; end if;
  if a->>'credencial' is distinct from k->>'credencial' then return 'assinatura de outra chave'; end if;
  begin
    cli := pts_hml.d1_b64u(a->>'cliente'); cd := convert_from(cli, 'UTF8')::jsonb;
    if cd->>'type' is distinct from 'webauthn.get' then return 'tipo WebAuthn inválido'; end if;
    if cd->>'origin' is distinct from k->>'origem' then return 'origem inválida'; end if;
    desafio := rtrim(translate(encode(extensions.digest(convert_to(p_corpo, 'UTF8'), 'sha256'), 'base64'), '+/', '-_'), '=');
    if cd->>'challenge' is distinct from desafio then return 'assinatura não corresponde à decisão'; end if;
    aut := pts_hml.d1_b64u(a->>'autenticador');
    if length(aut) < 37 or substring(aut from 1 for 32) <> extensions.digest(convert_to(k->>'rp', 'UTF8'), 'sha256') then return 'rpId inválido'; end if;
    if get_byte(aut, 32) & 5 <> 5 then return 'sem presença/verificação do usuário'; end if;
    rs := pts_hml.d1_der_rs(pts_hml.d1_b64u(a->>'assinatura'));
    if rs is null then return 'assinatura inválida'; end if;
    if (pts_hml.d1_p256_confere(pts_hml.d1_p256_num(extensions.digest(aut || extensions.digest(cli, 'sha256'), 'sha256')), rs[1], rs[2],
                                   (k->>'qx')::numeric, (k->>'qy')::numeric)) is not true then return 'assinatura inválida'; end if;
    return null;
  exception when others then return 'ilegível: ' || left(sqlerrm, 100);
  end; end $$;

do $$ declare s record; begin
  for s in select pr.oid::regprocedure f from pg_proc pr join pg_namespace ns on ns.oid = pr.pronamespace
           where ns.nspname = 'pts_hml' and (pr.proname like 'd1\_p256%' or pr.proname in ('d1_b64u', 'd1_der_rs', 'd1_passkey_confere', 'd1_chave_renato')) loop
    execute 'revoke all on function ' || s.f || ' from public, anon, authenticated, service_role'; end loop; end $$;
commit;
