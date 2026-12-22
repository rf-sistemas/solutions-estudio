# D4 · SOL20-BOTAO-01 · S20-6 da auditoria D3 (solutions-tests 98d7424)

22/12/2026 · ramo `claude/d4-s20-motor`, sobre `9835cf8`, o commit que o HML importa. Laboratório com Postgres 16 descartável e GitHub
simulado. Nada implantado, publicado ou mesclado. S20-1 e S20-2 estão no ramo `claude/d4-s20-central` (`autonomia-d4/S20-CORRECOES.md`).

## O que mudou
Hoje a ação `aprovar` do Motor publica só com a sessão aberta. Agora exige a passkey do Renato para aquele pedido:
1. `preparar_publicacao` devolve o texto a assinar: pedido, projeto, repositório, versão, commit da prévia, commit do main e hora.
2. A passkey assina esse texto. O servidor confere com a chave pública já fixada na guarda; não há segredo novo.
3. `aprovar` só segue com a assinatura válida, grava a prova e publica o **commit assinado**, não a ponta do ramo.

| Situação | Resposta |
|---|---|
| sem autorização | 428 |
| pedido fora de aprovação, ou prévia, versão ou main mudaram depois da assinatura; autorização já usada | 409 |
| passkey errada ou autorização com mais de 10 minutos | 403 |
| não foi possível gravar a prova | 503, não publica |
| projeto SOL | 403: a SOL não é publicada pelo Motor |

A prova fica em `public.motor_publicacoes`, só de inserção (`sql/d4_motor_publicacao.sql`).

## Aplicação (só com autorização do Renato)
1. Dono da tela liga o botão "Aprovar e publicar" a `assinatura/publicar-com-passkey.mjs`. **Sem isso o botão recebe 428 e não publica.**
2. `sql/d4_motor_publicacao.sql`. 3. `estudio-motor` deste ramo.

## Volta
Reimplantar o `estudio-motor` de `9835cf8` e rodar `sql/d4_motor_publicacao_volta.sql`, que preserva a tabela se já houver prova.
**Voltar reabre o S20-6.**

## Verificação (`evidencias/s20/`)
| O que rodou | Resultado |
|---|---|
| `testes/publicacao.sh`: testes, contraprova no 9835cf8 e volta | 14 de 14; o 9835cf8 publica só com a sessão |
| `testes/publicacao-mutacoes.mjs`: defeitos plantados | 21 de 21 pegos, mais o controle |
| `testes/rodar.sh`: suíte anterior do canal | 90, 62 e 62, todos passam |
| `implantacao/estudio-motor/conferir.sh` | código = base mais os dois patches |
| PUB-M5 da suíte original do D3 | passa |

O teste antigo G02 foi ajustado: desfaz o patch do S20-6 antes de comparar com a base.

## Limites
- Assinatura testada com passkey fictícia; não foi feita com o aparelho do Renato nem com o GitHub real.
- Das mutações antigas do canal, rodaram de novo as 44 do Motor, da guarda e da tela (44 pegas). Das 69 do SQL do canal, que não mudou,
  só 15 foram repetidas (15 pegas); as outras 54 não.
- Contraprovas do D3 no Motor que trocam a linha `if (ped.status !== "aguardando")` precisam apontar para a guarda nova.
- Entre conferir o main e mesclar há um intervalo mínimo, que já existia.
