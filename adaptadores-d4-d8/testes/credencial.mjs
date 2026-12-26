// D7 · roda o script de credencial.html com uma página de mentira e o WebCrypto real. Nada é gravado nem mostrado.
import fs from "node:fs"; import crypto from "node:crypto";
const js = [...fs.readFileSync(process.argv[2], "utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
async function gerar(quem) {
  const el = {}, $ = (id) => (el[id] ??= { style: {}, value: "", textContent: "" });
  const document = { getElementById: $, querySelector: () => ({ value: quem }), querySelectorAll: () => [] };
  new Function("document", "window", "navigator", "console", js)(document, { addEventListener() {} }, {}, { log() {} });
  await $("gerar").onclick(); if (!$("pub").value) throw new Error($("res1").innerHTML); return { el, pub: JSON.parse($("pub").value) };
}
const { el, pub } = await gerar("d6"), pem = (v) => crypto.createPrivateKey(Buffer.from(v, "base64").toString()), der = (k) => crypto.createPublicKey(k).export({ type: "spki", format: "der" });
const certo = el.lAss.textContent === "PONTE_D6_ROTINA_ASSINATURA" && el.lCif.textContent === "PONTE_D6_ROTINA_CIFRA" && el.lTok.textContent === "PTS_DEV6_TOKEN" && el.lHm.textContent === "PTS_DEV6_HMAC" && el.lSup.textContent === "PTS_HMAC_DEV6"
  && pub.agente === "desenvolvedor-6" && pub.identidade === "d6-rotina" && der(pem(el.vAss.value)).equals(der(pub.assinatura_ed25519)) && der(pem(el.vCif.value)).equals(der(pub.cifra_x25519))
  && /^[0-9a-f]{64}$/.test(el.vTok.value) && el.vTok.value !== el.vHm.value && pub.token_sha256 === crypto.createHash("sha256").update(el.vTok.value).digest("hex");
const limpo = ["vAss", "vCif", "vTok", "vHm"].every((c) => !el.pub.value.includes(el[c].value)) && !/PRIVATE/.test(el.pub.value);
const d1 = await gerar("rotina"), igual = Object.keys(d1.pub).join() === "identidade,agente,assinatura_ed25519,cifra_x25519,impressao,criada_em" && d1.pub.agente === "dev1-claude" && !d1.el.vTok?.value;
console.log(`d6 ${certo ? "certo" : "ERRADO"}; publico ${limpo ? "limpo" : "VAZA"}; d1 ${igual ? "igual" : "MUDOU"}`);
