# Contrato de dados reais · ALTERACAO-MAESTRO/1 (D7, proposta para o D8)

**Desligado.** `integracao.html` só lê o que o adaptador entregar em `window.MAESTRO_ADAPTADOR`. Sem ele, mostra "A ligação com o Maestro ainda não foi feita".
A simulação (`index.html`, `piloto.js`, `fonte-simulada.js`) nunca é carregada nessa página, e a fonte real nunca é carregada na prévia.

```
window.MAESTRO_ADAPTADOR = {
  ler(): Promise<leitura>,            // obrigatório
  enviar(decisao): Promise            // opcional; sem ele a tela fica só leitura
}
```

## Leitura
| Campo | Conteúdo | De onde deve vir |
|---|---|---|
| `formato`, `origem`, `lido_em` | `"ALTERACAO-MAESTRO/1"`, `"maestro"`, data ISO | adaptador |
| `demanda` | `{ codigo, titulo, tela }` | tarefa PTS |
| `ciclo` | `{ situacao }`, uma das situações do `MAESTRO-CICLO/2` | `ciclo.mjs` do D1 |
| `anterior` | `{ commit, html, sha256, largura }` | tela no commit de base |
| `propostas[]` | `{ n, commit, html, sha256, largura }`, n = 1, 2… | tela no commit da linha `ENTREGA:` |
| `pedido[]` | `{ seletor, nome, propriedade }`, ex.: `#consultar`, "Botão Consultar", `height` | ordem `executar` |
| `parecer` | `null` ou `{ resultado: APROVADO\|CORRIGIR, ordem, commit, em }` | linha `PARECER:` conferida pelo D4 |
| `decisao` | `null` ou `{ resultado: aprovada\|rejeitada, commit, por, em, prova: { tipo: "pts_decisao", id } }` | decisão da PTS |
| `autorizacao` | `null` ou o mesmo formato, com `resultado: "autorizada"` | decisão da PTS (motivo a definir) |
| `historico[]` | `{ em, quem, texto }` | atividade da PTS |

- `sha256` é o do texto de `html`. A tela recalcula e recusa se não conferir.
- `html` é uma tela completa, com estilos embutidos, até 2 MB. Scripts não rodam e nada é buscado na internet; imagens e fontes só em `data:`.
- `largura` é a mesma nas duas versões (320 a 2560 px).
- `propriedade`: `backgroundColor`, `color`, `height`, `width`, `fontSize`, `fontWeight`, `borderRadius` ou `borderColor`.

## Decisão enviada · DECISAO-MAESTRO/1
`{ formato, tipo, codigo, proposta, commit, sha256, chave, texto?, valores? }`, com `tipo` = `aprovar`, `pedir_ajuste` ou `autorizar_publicacao`.
- Não leva o nome da pessoa. **O servidor identifica quem decidiu pela sessão autenticada** e confere commit, SHA-256 e etapa de novo. A trava da tela sozinha não protege.
- `chave` serve para o servidor não registrar duas vezes o mesmo envio.
- Não existe decisão "publicar".

## Regras que a tela já cumpre
1. Parecer, decisão e autorização só valem no commit da última proposta e na ordem certa no tempo.
2. Leitura com mais de 10 minutos não permite decidir (mesma vigência usada pelo Maestro).
3. Depois de enviar, a tela espera a próxima leitura trazer o registro. Nunca marca "Aprovada" por conta própria.
4. Situação, formato, hash ou prova desconhecidos: leitura recusada.
5. Nada do Maestro fica guardado no navegador, só preferências de tela e o rascunho do ajuste.

## Falta definir
| Item | Quem |
|---|---|
| Adaptador `ler()` e onde ele roda | D8 |
| Origem do `html` das duas versões: hoje o Maestro entrega repositório, ramo e commit, não a tela | D8 com D1 |
| Rota autenticada para `enviar()` e registro na PTS | D8 com D4 |
| Como a autorização de publicação aparece na PTS | D4, com decisão do Renato |
