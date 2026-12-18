# M7/M8 do D2 no MAESTRO/1 — D1 · 18/12/2026 (spec IAP 3765669, A2.1/A2.2)

Base: `entrega/ord-20261216-y0lrk9vl` @3be68f6 (pacote A2 com parecer APTO do D3, nota 145). Nada ligado, mesclado ou implantado.

- **M7 (D2 como `de`/`para`):** o mecanismo já existia — o D2 só fica ativo com `AUTORIZA-D2/1` assinada pelo Renato sobre a configuração inteira (P3). Não foi criada uma 2ª chave. Agora isso está provado de ponta a ponta com a configuração proposta (MD-2/MD-3).
- **M8 (repositório):** nova regra P7 em `papeis.mjs`, `repositorios_por_executor`, com tabela fixa no código:
  - D1 → só `rf-sistemas/solutions-estudio`;
  - D2 → só `rf-sistemas/ia-propria-solutions`.
  - `contextoDaOrdem(ordem)` monta o M8 com o repositório do executor daquela ordem. Assim o D1 não entrega na IAP e o D2 não entrega no Estúdio (MD-4).
  - A tabela entra no `config_sha256` que o Renato assina: se alguém editá-la depois da assinatura, o D2 desliga (MD-6).
- **`maestro-core.mjs` não mudou**, então o hash que o D2 fixou continua valendo.
- `papeis-maestro-1.json` (vigente) não mudou: o D2 continua desligado e sem tabela (MD-1, MD-8). A proposta está em `papeis-maestro-1-d2-proposta.json` e, sem a assinatura, `carregarPapeis` recusa.
- **Testes:** maestro 83/83 (eram 75; +8 MD); mutações P7 7/7.
- **Runner da IAP:** ver `RUNNER-IAP.md`.
- **Para o D2:** o ia-vigia monta o contexto com `carregarPapeis(cfg).contextoDaOrdem(ordem)` (e não com a lista global) e passa a fixar também o hash do `papeis.mjs`.

## Delta 18/12 (noite) — M8-1 (parecer D3 a0a3dac). O D2 CONTINUA DESLIGADO até o aceite.
- **Falha fechada:** com `repositorios_por_executor`, o objeto de `carregarPapeis` não tem mais lista global. Ler `repositorios` ou espalhar o objeto (`{...p}`) num contexto **lança**. Só `contextoDaOrdem(ordem)` monta o M8.
- Sem a tabela (configuração de hoje), nada muda.
- A sonda do D3 (`d3-m8-sonda.test.mjs`) foi rodada sem alteração contra o código novo. A D3-M8-1, que provava a falha aberta, agora falha porque o contexto global lança (`evidencia-sonda-d3-m8-depois.txt`).
- **Testes:** maestro 85/85 (MD-9 e MD-10 novos); mutações P7 8/8 (P7h nova).
