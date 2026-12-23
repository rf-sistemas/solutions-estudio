// D8 · grava retrato-d4.json: respostas REAIS da rota do D4 (laboratório, dados fictícios), usadas pelos testes de regra e pela prévia. Rodar: RETRATO=1 bash testes/coordenacao-estudio/rodar.sh
import { writeFileSync } from "node:fs"; import assert from "node:assert/strict";
const { novo, item, D } = await import(process.env.D4_WT + "/coordenacao-d4/testes/lab.mjs");
const R = {}, l = await novo({ d3: false }), c = await l.pedir("Joana, o botão Consultar está apagado. Deixe azul."); await l.responde(c.prot, "Analisei. A proposta está logo abaixo.");
const foto = async (k) => { R[k] = { ordens: await l.http("GET", `/${c.prot}/ordens`), conversa: await l.http("GET", "/" + c.prot) }; }, anda = async () => { await l.passar(15); return l.rodar(); }, de = (n) => l.rot.recebidos.filter((x) => x.agente === D(n)).at(-1);
const p = await l.propor(c, [item(6), item(4, "Guardar a cor nova no cadastro")], { teto_ordens: 4 }); assert.equal(p.status, 201); await foto("proposta");
assert.equal((await l.autorizar(c.prot)).status, 201); await foto("autorizada"); await l.rodar(); await foto("ligada_sem_janela"); await l.janela(p.proposta); await anda(); await foto("executando");
await l.entrega(de(6)); await l.entrega(de(4)); await anda(); await foto("auditoria"); const a = (await l.ordens(p.proposta)).filter((o) => o.para === D(3));
await l.parecer("CORRIGIR", { codigo: a[0].codigo }); await l.parecer("APROVADO", { codigo: a[1].codigo, direto: false }); await anda(); await foto("corrigir");
R.compl = await l.complementar(c.prot, { ordens: 4, custo_brl: 0, horas: 8 }); assert.equal(R.compl.status, 201); await foto("complementada"); await anda(); await foto("depois_do_complemento");
R.susp = await l.http("POST", `/${c.prot}/ordens/suspender`, { proposta: p.proposta, motivo: "Quero rever antes" }); assert.equal(R.susp.status, 200); await foto("suspensa");
await l.rot.fechar(); writeFileSync(new URL("retrato-d4.json", import.meta.url), JSON.stringify(R, null, 1) + "\n"); console.log("✔ retrato gravado"); process.exit(0);
