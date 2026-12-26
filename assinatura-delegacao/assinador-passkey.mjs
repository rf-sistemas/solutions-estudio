// Passkey de verdade (D7). A PRÉVIA NÃO CARREGA ESTE ARQUIVO. Mesma chamada de atividade.html e de assinatura-maestro/ (cópia sem mudança no código).
// A passkey do Renato pertence ao endereço rf-sistemas.github.io: em qualquer outro endereço o tablet não a oferece.
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export async function assinarComPasskey(texto, { rp, credencial }) {
  const a = await navigator.credentials.get({ publicKey: { challenge: await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)), rpId: rp, userVerification: "required", timeout: 60000,
    allowCredentials: [{ type: "public-key", id: deB64u(credencial) }] } });
  return { credencial: b64u(a.rawId), autenticador: b64u(a.response.authenticatorData), cliente: b64u(a.response.clientDataJSON), assinatura: b64u(a.response.signature) };
}
