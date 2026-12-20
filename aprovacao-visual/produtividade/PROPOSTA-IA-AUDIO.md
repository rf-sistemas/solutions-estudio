# Proposta · Observações por áudio → IA própria → demandas para os desenvolvedores

Demanda nº 20, etapa 7 (pacote definitivo) · D6 · 20/12/2026.
**Só proposta. Nada foi implementado, ligado ou contratado.** Depende de autorização da coordenação e do trabalho do D4 (canal e custos de IA)
e do D7 (Estúdio). Nenhum arquivo deles foi alterado.

## 1. Objetivo

O Renato marca a tela, fala o que precisa mudar e a IA própria (IAP) transforma cada observação em uma demanda clara para o desenvolvedor
certo. Ele confere e aprova antes de qualquer envio.

## 2. O que já existe e seria reaproveitado

| Peça | Onde | Uso nesta proposta |
|---|---|---|
| Observação numerada com áudio preso à marcação (id, versão, hash, duração) | D6 etapa 7 (`anotarMarcacao`, `observacoes`) | Entrada: cada observação já tem recorte, tipo, cor, texto e áudio |
| Pacote com SHA-256 dos bytes, sem descarte silencioso | D6 etapa 6 (`sol.anexos-d6/1`) | Transporte do áudio e do recorte até o servidor, conferido byte a byte |
| Ditado com privacidade (consentimento por pessoa, nada externo sem autorização) | D6 + apontamento D4 `49e7e84`, D-1 do D7 na v14 | Mesma regra para transcrever áudio |
| Cliente da IA Própria (IAP v0.1.8): `novaConversa`, `enviar`, `rotear`, `buscarMemoria` | `ia/cliente-ia-solutions.js` (só leitura) | Interpretar a fala e sugerir o desenvolvedor pelo `rotear` |
| Controle e economia de IA (limites, simulação 1/5/10) | D4 `claude/d4-custos-ia` `52817ca` (só leitura) | Teto de gasto por revisão e por dia antes de chamar a IA |
| Canal do D4: `dePedidoCapturaD6`, `deMensagemD6` | D4 `be0b5be` | Saída: o pedido vai pelo canal que já existe |

## 3. Fluxo proposto

```
Marcação (D6)            Estúdio (D7)                    IA própria (IAP)                Canal (D4)
─────────────            ────────────                    ────────────────                ──────────
obs. nº + áudio  ──►  "Gerar demandas" (botão)  ──►  1 transcrever (só com consentimento)
                                                      2 entender: o quê, onde, prioridade
                                                      3 rotear: D6 visual, D7 Estúdio…
                     ◄── rascunho de demandas  ◄──    (nada é enviado ainda)
Renato confere, edita, junta ou descarta
                     "Enviar demandas aprovadas" ─────────────────────────────────────►  pedido por desenvolvedor
```

1. **Transcrição.** Só depois do consentimento da pessoa (a mesma regra do ditado). Primeiro no aparelho, quando o navegador permitir;
   no servidor só com autorização registrada. O áudio original nunca é apagado nem trocado; a transcrição guarda o hash do áudio de origem.
2. **Interpretação.** A IAP recebe, por observação: transcrição, texto escrito, tipo da marcação, recorte (imagem), projeto e versão.
   Devolve um rascunho estruturado (abaixo). Sem conseguir, responde “não entendi” e a observação fica para o Renato escrever.
3. **Roteamento.** `IAP.rotear` sugere o desenvolvedor. A sugestão aparece com o motivo, e o Renato pode trocar.
4. **Conferência humana obrigatória.** Nenhuma demanda sai sem o Renato aprovar, uma a uma ou em bloco. Ele pode juntar observações
   parecidas, separar uma em duas, mudar a prioridade e descartar.
5. **Envio.** Pelo canal do D4, como pedido, com os anexos da etapa 6 (recorte, imagem marcada, áudio e transcrição) e a ligação com a
   revisão, a versão analisada e o número da observação.

### Rascunho de demanda (formato proposto `sol.demanda-visual/1`)

```json
{ "formato": "sol.demanda-visual/1", "revisao": "REV-…", "versao": "V-…", "hash_versao": "sha256:…",
  "observacoes": [2], "marcacoes": ["M-…"], "projeto": "TST",
  "titulo": "Botão Fazer check-in alinhado à direita", "descricao": "…", "criterio_de_aceite": ["…"],
  "prioridade": "normal", "destino_sugerido": "D7", "motivo_destino": "componente do Estúdio",
  "fontes": { "audio_sha256": "…", "transcricao_sha256": "…", "texto": "…" },
  "gerado_por": "IAP", "aprovado_por": null, "publicacao_autorizada": false }
```

## 4. Regras que a proposta mantém

- Aprovação visual e demanda **não** autorizam publicação, implantação nem merge (`publicacao_autorizada: false` sempre).
- Sem dados de cliente na IA além do que a pessoa marcou; sem envio para fora sem consentimento registrado.
- Teto de custo por revisão e por dia, com os controles do D4; acima do teto, a IA para e avisa (nada é cobrado sem autorização).
- Tudo no histórico com hash: transcrição, rascunho, edição do Renato e envio.
- Funciona sem IA: se a IAP estiver indisponível (503), o Renato escreve a demanda e o resto do fluxo segue igual.

## 5. Etapas sugeridas (cada uma com aprovação própria)

| Etapa | Entrega | Quem |
|---|---|---|
| A | Protótipo isolado: botão “Gerar demandas” com IA simulada e formato `sol.demanda-visual/1` | D6 |
| B | Transcrição no aparelho e consentimento (sem servidor) | D6 com D4 |
| C | Interpretação e roteamento pela IAP em ambiente de teste, com teto de custo | D4 (IAP) com D6 |
| D | Envio pelo canal e recebimento pelos desenvolvedores | D4 e D7 |
| E | Teste físico no Galaxy Tab e no Dell, e auditoria independente | Renato e D5 |

## 6. Riscos e decisões para a coordenação

- **Custo de IA:** transcrição e interpretação consomem a IAP. Decidir teto antes da etapa C.
- **Privacidade da voz:** decidir se a transcrição pode sair do aparelho e para onde.
- **Erros de interpretação:** por isso a conferência do Renato é obrigatória e o áudio original sempre acompanha a demanda.
- **Contrato da IAP:** o pedido usa `contratos/ia-solutions-openapi.yaml`; qualquer rota nova é do D4.
