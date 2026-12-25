// D8 · gera o par VAPID das notificações do tablet. Rodar uma vez, na máquina de quem implanta. A privada vai só para os segredos da função;
// a pública vai no avisos_vigia_ligar.sql. Trocar o par obriga a ligar de novo os avisos em cada aparelho. Nunca gravar a privada no repositório.
const b64u = (b) => Buffer.from(b).toString("base64url"), k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
console.log("VAPID_PUBLICA=" + b64u(await crypto.subtle.exportKey("raw", k.publicKey)) + "\nVAPID_PRIVADA=" + (await crypto.subtle.exportKey("jwk", k.privateKey)).d);
