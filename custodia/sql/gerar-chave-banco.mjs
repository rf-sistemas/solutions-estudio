// D1 · L-1 — gera pts_hml.d1_chave_renato() a partir do JSON da chave (o mesmo que o conferir.mjs lê: credencial, spki, rp, origem).
// Uso:  node custodia/sql/gerar-chave-banco.mjs custodia/renato-passkey.json > /tmp/d1_chave_renato.sql
// A saída leva a impressão (sha256 do SPKI, 32 hex, a mesma de impressaoDe) para conferir com a raiz registrada antes de aplicar.
import fs from "node:fs"; import crypto from "node:crypto";
const k = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
for (const c of ["credencial", "spki", "rp", "origem"]) if (typeof k[c] !== "string" || !k[c]) throw new Error("chave sem o campo " + c);
const der = Buffer.from(k.spki.replace(/-/g, "+").replace(/_/g, "/"), "base64"), jwk = crypto.createPublicKey({ key: der, format: "der", type: "spki" }).export({ format: "jwk" });
if (jwk.kty !== "EC" || jwk.crv !== "P-256") throw new Error("a chave não é P-256");
const num = (b) => BigInt("0x" + Buffer.from(b, "base64url").toString("hex")).toString(10), imp = crypto.createHash("sha256").update(der).digest("hex").slice(0, 32);
const v = { credencial: k.credencial, rp: k.rp, origem: k.origem, qx: num(jwk.x), qy: num(jwk.y), impressao: imp };
if (Object.values(v).some((x) => /['\\]/.test(x))) throw new Error("caractere inesperado na chave");
process.stdout.write(`-- gerado por custodia/sql/gerar-chave-banco.mjs · impressão ${imp}\ncreate or replace function pts_hml.d1_chave_renato() returns jsonb language sql immutable parallel safe as $$ select '${JSON.stringify(v)}'::jsonb $$;\nrevoke all on function pts_hml.d1_chave_renato() from public, anon, authenticated, service_role;\n`);
