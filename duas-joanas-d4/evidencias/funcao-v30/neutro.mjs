// ORD-20261227-7N61AYDE · trechos que DESCREVEM o trabalho ou limitam a segurança e não são condição prévia para encaminhar ao D1.
// Igual a joana_memoria._enc_neutro no banco (paridade testada em testes/paridade.mjs). Aplicado ao texto já normalizado (normEnc/_enc_norm).
// Cada padrão é estreito: fora da forma exata, a regra antiga vale e a condição continua bloqueando.
export const NEUTRO = [
  // 339: "após a entrega, ao D3 para auditoria" é o passo SEGUINTE do ciclo; a auditoria só existe depois de uma entrega válida
  [/\b(?:apos (?:a |sua )?|depois d[ae] (?:sua )?)(?:entrega|conclusao)(?: d[ao] d1)?,? (?:(?:ao|para o|pro|pra o) d3|para (?:a )?auditoria)\b/g, " "],
  // 373: limite de segurança negado ("sem ultrapassar autorizações assinadas") não pede autorização nova
  [/\bsem (?:ultrapassar|exceder|extrapolar|violar|ferir|desrespeitar|contrariar) (?:as |os |a |o )?(?:autorizacoes|autorizacao|permissoes|permissao|aprovacoes|aprovacao)(?: (?:assinadas?|vigentes?|concedidas?|dadas?|existentes?))?\b/g, " "],
  // 373: item do relatório ("o que depende da minha assinatura ou autorização") descreve o que entregar, não espera nada antes.
  // YEB1XTEH: só "minha" (de quem pede). "do Renato", "sua" ou "da minha assinatura ou da autorização do Bruno" continuam condição
  [/\b(?:o|do|no|com o) que depende d[ae] minha (?:assinatura|autorizacao|aprovacao)(?: (?:ou|e) (?:d[ae] )?(?:minha )?(?:assinatura|autorizacao|aprovacao))?(?! (?:d[aeo]s?|pel[ao]s?)\b)\b/g, " "],
  // 520: "Validar em laboratório" no imperativo, abrindo a oração, é trabalho do D1. YEB1XTEH: "… e validar em laboratório" não abre oração (pode ser tarefa de outra pessoa). "após validar", "validado pelo X" e "se validar" continuam condição
  [/(^|[.!;:,\n] ?)(?:validar|valide|validem)(?: (?:tudo|isso|a entrega|o resultado))? (?:em|no) laboratorio\b/g, "$1 "],
];
export const neutro = (n) => NEUTRO.reduce((s, [r, t]) => s.replace(r, t), String(n ?? "")).replace(/ {2,}/g, " ");
// 520 (só JS: o banco não tem essa regra): "D3 auditará somente essa alteração" diz o que o D3 confere, não ressalva o envio
export const AUDITA_SO = /\b(?:o )?d3 (?:auditara|audita|vai auditar|devera auditar|deve auditar) (?:somente|apenas|so) (?:essa|esta|a|o) (?:alteracao|entrega|mudanca|delta)\b/g;
