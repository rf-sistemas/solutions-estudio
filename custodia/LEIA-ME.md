# Custódia da autoridade humana (OD 016 · M-01)

- **renato-passkey.json**: a chave PÚBLICA da passkey do Renato, fixada aqui (ramo main) e não no Supabase.
  Só existe depois que o Renato cadastra a chave na tela de homologação. O D1 fixa a chave e o Renato confere a impressão na tela.
  A partir da data `desde`, toda decisão precisa da assinatura dessa passkey. Sem ela, a pts-hml recusa (428/403).
- **conferir.mjs**: conferência independente, roda fora do Supabase. Usa a chave daqui, não a do banco.
  Acusa qualquer decisão sem assinatura válida, por exemplo uma forjada por quem administra o projeto Supabase.
- Recomendação ao Renato: proteger o ramo main exigindo a revisão dele para mudanças em `custodia/` (CODEOWNERS).
