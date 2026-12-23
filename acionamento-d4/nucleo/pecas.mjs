// D4 · SOL20-BOTAO-01 — carrega as peças reaproveitadas (extraídas por preparar.sh nos commits fixados). Nenhuma é copiada nem alterada.
import path from "node:path"; import fs from "node:fs"; import { pathToFileURL } from "node:url";
import { classificarFila, conferirDuplicidade } from "../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega, lerParecerVinculado } from "../../autonomia-d4/coordenacao/proximo-passo.mjs";
const imp = (...p) => import(pathToFileURL(path.join(...p)).href);
const { D4_REG, D4_D1, D4_CORE } = process.env;
if (!D4_REG || !D4_D1 || !D4_CORE) throw new Error("rode antes: source acionamento-d4/preparar.sh");
export const Registro = await imp(D4_REG, "registro-core.mjs");                               // D7
export const { distribuir } = await imp(D4_D1, "distribuicao/distribuicao.mjs");              // D1
export const { ESPECIALIDADES, DESENVOLVEDORES } = await imp(D4_D1, "distribuicao/cenarios.mjs");
export const { conferirConclusao } = await imp(D4_D1, "ciclo/entrega.mjs");
export const { salvarEstado, carregarEstado } = await imp(D4_D1, "ciclo/estado.mjs");
export const Ordens = await imp(D4_CORE, "custodia/ordens-core.mjs");                         // D1 + proposta das barreiras (só na cópia)
export const { passkeyDeTeste } = await imp(D4_REG, "testes/apoio.mjs");                      // passkey de TESTE do D7
export const escopo = JSON.parse(fs.readFileSync(path.join(D4_REG, "escopo.json"), "utf8"));
export const registroReal = fs.readdirSync(path.join(D4_REG, "agentes")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(D4_REG, "agentes", f), "utf8")));
export { classificarFila, conferirDuplicidade, lerEntrega, lerParecerVinculado };
