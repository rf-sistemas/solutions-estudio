# Proposta · observações da prévia → demandas para os desenvolvedores

D7 · 20/12/2026 · **só proposta, aguardando as recomendações da coordenação e as decisões R-1 a R-4 do Renato.** Nada aqui está ligado: nenhum código novo, nenhum evento enviado, nenhuma mudança no Maestro,
na Central, no Registro de Agentes, no canal do D4 ou no D8. As decisões marcadas **[R]** são do Renato.

## 1. De onde vêm os dados (já existem no ramo)

| Origem | O que traz | Onde |
|---|---|---|
| `observacoes(vid)` (etapa 7 do D6) | lista numerada 1, 2, 3… por versão: `n`, `marcacao` (id estável), `tipo`, `cor`, `caixa` (x0,y0,x1,y1), `texto`, `anotacoes[]` (texto e/ou áudio com `hash` e `duracao`, `autor`, `criado_em`) | `aprovacao-visual/prototipo/aprovacao-core.js` |
| Relatório consolidado (etapa 7) | por versão: `hash`, imagem marcada e um recorte por observação | `produtividade-marcacao.js`, `dadosRelatorio()` |
| Pacote `sol.anexos-d6/1` (etapa 6) | anexos com sha256 conferido, projeto e versão de referência | `aprovacao-visual/anexos/` |
| `comparacao:decisao` (etapa 5) | aprovadas × ajustes por área | `paineis/estudio-comparacao.js` |
| Registro de aprovação (preparação) | `sol_aprovacao_v1:<pessoa>:<proj>:<pedido>` com `previa_sha256` e `publicacao_autorizada:false` | `paineis/estudio-aprovacao.js` |

## 2. Formato proposto: `sol.demanda-obs/1`

Uma demanda por **pedido de ajuste** (não por observação), com uma linha por observação:

```json
{
  "formato": "sol.demanda-obs/1",
  "origem": { "projeto": "<codigo>", "pedido": "<id>", "versao": "<vid>", "previa_sha256": "<hex>" },
  "autor": "<pessoa>", "criado_em": "<ISO>",
  "itens": [
    { "n": 1, "marcacao": "<id estável>", "tipo": "seta|retangulo|…", "caixa": [x0, y0, x1, y1],
      "texto": "…", "audio": [{ "hash": "<sha256>", "duracao": 12.3 }],
      "recorte_sha256": "<hex>", "area": "<área da comparação, se houver>" }
  ],
  "anexos": [{ "nome": "…", "sha256": "<hex>" }],
  "comparacao": { "aprovadas": 3, "ajustes": 1 },
  "publicacao_autorizada": false
}
```

Regras:
- Só **hashes** e textos saem do Estúdio. Imagens, recortes e áudios ficam onde já estão (armazenamento do anexo) e são referenciados pelo sha256.
- `publicacao_autorizada` é sempre `false`: uma demanda nunca publica nem aprova.
- Áudio sem transcrição vai como referência; transcrever é decisão **[R]** (custo).
- Observação sem texto e sem áudio entra como "ver marcação n" (o recorte basta).

## 3. Quem gera e quem recebe

1. **Estúdio (D7):** ao tocar em "Pedir ajuste", monta o `sol.demanda-obs/1` e o mostra à pessoa para conferir. Nada é enviado sozinho.
2. **Envio:** um único evento `estudio:demanda-obs` na página. Quem o leva adiante é decisão **[R]**:
   - (a) a Joana lê pelo `mcp-estudio` (sem mudar o canal do D4);
   - (b) o Registro de Agentes encaminha ao dev do projeto (precisa do mapa de alcance, hoje fixo no D1);
   - (c) só cópia para colar (o mais simples; pode ser o primeiro passo).
3. **Desenvolvedor:** recebe a demanda com o número de cada observação igual ao da tela, para responder "1 feito, 2 feito, 3 dúvida".
4. **Volta:** a nova prévia traz o mesmo `marcacao` id; a comparação mostra o que mudou em cada número.

## 4. Fases sugeridas

| Fase | Entrega | Muda algo fora do Estúdio? |
|---|---|---|
| O-1 | botão "Copiar como demanda" (texto + JSON) no pedido de ajuste | não |
| O-2 | evento `estudio:demanda-obs` na página + teste | não |
| O-3 | leitura pela Joana / Registro (opção escolhida) | sim, precisa autorização **[R]** |
| O-4 | retorno por número na nova prévia | não |

## 5. Decisões do Renato

- **[R-1]** destino da demanda: (a), (b) ou (c).
- **[R-2]** transcrever áudio das anotações? (custo)
- **[R-3]** uma demanda por pedido de ajuste (proposta) ou uma por observação.
- **[R-4]** começar pela fase O-1 depois da publicação da v14.
- O formato depende do **pacote definitivo da etapa 7 do D6**; se o D6 mudar `observacoes()`, este documento acompanha.

## 6. Decisões da coordenação (20/12, 22:56Z) e divisão do trabalho

| Decisão | Texto |
|---|---|
| R-1 | destino: **Joana pelo MCP**, com distribuição posterior pelo Maestro (`estudio_encaminhar` → tarefa PTS) |
| R-2 | transcrição **local pela IA própria**, com consentimento e sem API paga |
| R-3 | **uma demanda por pedido de ajuste**, com observações numeradas individualmente |
| R-4 | começar O-1 e O-2 **em laboratório** |

**Sem duplicar:** o núcleo de O-1/O-2 já está em laboratório na **etapa 8 do D6** (`claude/d6-etapa8-demandas` @39ef4ca:
`demandas/demandas-core.js`, uma demanda por ajuste com observações numeradas, transcrição pela IAP só com consentimento, custo 0,
guia `demandas/INTEGRACAO-D4-D7.md`). O formato `sol.demanda-obs/1` da seção 2 fica **substituído** pelo do D6.
Parte do D7, já feita em laboratório: o **destino R-1 dentro do Estúdio** — a conversa com a Joana pelo canal do D4 v4, ida e volta
(ramo `claude/d7-joana-estudio`, 13/13). Próximo passo do D7: aplicar a ponte e o patch de 1 linha que o D6 entregar para a etapa 8,
com `data-revisores="renato.couto"`, e rodar o ensaio, como nas etapas 3–7.
