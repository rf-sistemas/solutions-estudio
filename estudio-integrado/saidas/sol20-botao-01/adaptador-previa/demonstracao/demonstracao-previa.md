# Adaptador de leitura da prévia do Maestro — demonstração (laboratório)

Pedido: “Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.”

- Tela: D7 @83f6ccd sem alteração · Maestro: D1 @040253f no laboratório · adaptador D8-ADAPTADOR-PREVIA/1, somente leitura
- Situação: em_auditoria (interrompido após o auditor) · aguardando_renato (piloto pronto) · encerrada (após decisão de laboratório)

## O que mudou (tela do D7)

```
Cor de fundo
Botão Consultar
#6B7280
#1D4ED8
Pedida
Contraste com o texto: 4,8 → 6,7
Altura
Botão Consultar
40 px
48 px
Pedida
```

## Vínculo

- Demanda: DM-PED-20261222-9EF926B2
- Tarefa: TSK-20261222-1D24DD
- Pedido: PED-20261222-9EF926B2
- Ordem de execução: ORD-20261222-F4BA0D79
- Ramo: entrega/ord-20261222-f4ba0d79
- Commit: bb562e88622c07a79aef813dea2f7ece62bfdc05
- Base: 852fcc5f33a65b697a78da1a9e7283719e1fa54b
- Auditoria: APROVADO · ordem ORD-20261222-456FCFFF · D3 · rodada 1
- Parecer: laboratorio/pareceres@eae98893ec087e7932be49eea6a94316dfbfec8d/pareceres/ORD-20261222-456FCFFF.md (sha256 ce3de6d40d88b485f0309039f17c0d02b110824c06e5c045d1df83ca2e9d3b97)
- Versões: contrato ALTERACAO-MAESTRO/1 · tela D7 83f6ccd · Maestro D1 040253f · adaptador D8-ADAPTADOR-PREVIA/1 · proposta 1
- sha256 anterior: 82e930e6cb1085b2066321d27e44afbb069d6110ba18eaf1afc778aa7d2ce6a6
- sha256 proposta: 9ec6d0c0986d71c021789fc46e85bd08d4d7fc0ccfc9eed380f62783b829e9ea
- Manifesto da prévia D8: 495d7b96ce1363114950b564b0b732dcb6d836fdebdb83803fe1d8d4efac77c7
- Selo da leitura: e6169cf01d4f00b8c0a3a211401c03da64ac05c4292398cb46552517244adbb4

## Recusas

- prévia guardada alterada (#1d4ed8 → #1d4ed9 na cópia) — adaptador (servidor): Leitura recusada: prévia alterada: a tela guardada da proposta 1 (bb562e8) não é a do commit (sha256 ecc94107cdba × 9ec6d0c0986d).
- tela alterada no caminho (servidor → navegador) — navegador (vínculo): Leitura recusada: prévia alterada: o conteúdo de uma tela não confere com o sha256.
- leitura forjada por inteiro (tela + sha256 + vínculo + selo refeitos) — navegador: passa (limite documentado) · servidor: recusa: a tela de bb562e8 não é a tela do commit
- resposta da demanda DM-PED-20261222-16404E8E entregue para DM-PED-20261222-9EF926B2 — navegador (vínculo): Leitura recusada: a prévia pertence a outra demanda (DM-PED-20261222-16404E8E), não a DM-PED-20261222-9EF926B2.
- estado do Maestro com a entrega de DM-PED-20261222-16404E8E dentro de DM-PED-20261222-9EF926B2 — adaptador (servidor): a proposta 1 (0343a09) não vem de uma ordem da demanda DM-PED-20261222-9EF926B2

## Telas

- 01-em-auditoria.png — Entregue, em auditoria
- 02-piloto-oficial-aguardando-renato.png — Piloto oficial: auditoria favorável, aguardando o Renato
- 03-recusa-previa-alterada.png — Recusa: prévia guardada alterada
- 04-recusa-tela-no-caminho.png — Recusa: tela alterada no caminho
- 05-recusa-outra-demanda.png — Recusa: prévia de outra demanda
- 06-encerrada-decisao-laboratorio.png — Decisão de laboratório registrada: encerrada
