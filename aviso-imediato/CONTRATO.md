# AVISO-IMEDIATO/1

Contrato entre quem lê os fatos da Central e quem mostra ou usa o aviso. Só leitura: receber um aviso nunca autoriza nem emite ordem.

## Leitura
`public.avisos_imediatos(p jsonb)`, com o login da pessoa (papel `authenticated`).

| Pedido | Resposta |
|---|---|
| `{}` | Conclusões e impedimentos das últimas 24 h, do mais novo para o mais antigo, até 100 |
| `{"atividades":[123]}` | Só essas atividades, com as mesmas regras de acesso e de prazo (até 100 números) |

```json
{ "formato": "AVISO-IMEDIATO/1", "lido_em": "2026-12-23T14:00:00.120Z", "mais": false,
  "avisos": [ { "atividade": 123, "fase": "conclusao", "agente": "dev1-claude", "em": "2026-12-23T14:00:00.000Z",
    "ordem":   { "codigo": "ORD-20261223-ABCD1234", "estado": "concluida" },
    "tarefa":  { "id": "TSK-20261223-ABC123", "estado_pts": "atribuida" },
    "projeto": { "id": "teste", "nome": "Projeto de teste" } } ] }
```

- **`atividade`** é a chave do aviso (`pts_hml.ordem_atividade.id`). O mesmo número é sempre o mesmo aviso.
- **`fase`** é o fato que aconteceu: `conclusao` ou `impedimento`.
- **`ordem.estado`** é o estado da ordem no momento da leitura. Pode ter mudado depois do fato.
- **`tarefa.estado_pts`** é o estado no PTS. Conclusão da ordem não é conclusão da tarefa.
- **`mais: true`** quer dizer que há mais de 100 avisos no período.
- O detalhe escrito pelo agente não sai aqui. Ordem de controle e ordem sem tarefa não viram aviso.
- Erros: `42501` sem login ou sem ser operador ativo; `22023` pedido malformado. Projeto sem acesso não dá erro: a linha não vem.
- Como o navegador trata a recusa (v1): **401** (login vencido, `PGRST301`–`PGRST303`) = para de ler e chama `aoSessaoVencida` (ou mostra "Sua sessão venceu"); **403/404** (`42501`, `PGRST202`) = sem acesso: limpa os cartões, sem faixa de erro, nova leitura a cada 5 min; o resto (rede, 5xx, tempo esgotado) = falha passageira, com a faixa "sem conexão" e novas tentativas. Uma fonte própria (D8) pode marcar `erro.tipo = "sessao" | "sem_acesso" | "falha"`.
- Login renovado no caminho (v1.1, R-2): o 401 vale para o login com que a leitura saiu. Se `token()` já devolve outro, a fonte do Supabase lê de novo com o novo, e só um 401 do login vigente encerra a sessão. Uma fonte própria precisa fazer o mesmo antes de marcar `"sessao"`.
- Sem acesso ou sem o SQL (v1.1, R-1): a inscrição no Realtime segue o mesmo ritmo raro da leitura (5 min) e religa assim que a leitura volta.
- Um cartão por ordem e fase: se a mesma ordem tiver dois impedimentos, fica o mais novo (V-5).

## Sinal
Realtime, `INSERT` em `prova_eventos.dev_fila`, só com `atividade` e `fase`. O sinal pede uma leitura; ele não é o aviso.
Pode repetir, atrasar ou faltar. Quem consome precisa:
1. deduplicar por `atividade`;
2. ler tudo (`{}`) ao conectar, ao reconectar e de tempos em tempos.

## Encaixe para outra fonte
`EstudioAvisoImediato.iniciar({ pessoa, fonte, destino })` aceita qualquer `fonte` com:

| Função | O que faz |
|---|---|
| `ler(pedido)` | Devolve uma promessa com a resposta acima |
| `assinar(aoSinal, aoEstado)` | Opcional. Chama `aoSinal(atividade)` e `aoEstado(ligado)`; devolve a função que desliga |

`destino` é opcional: sem ele, os avisos ficam no alto, à direita; com ele, dentro do elemento indicado.

## Futura coordenação local na IAP (D2) — só contrato
A IAP pode consumir a mesma leitura e o mesmo sinal, sem fila nem formato novos. Nada foi implementado. Antes de usar, faltam:
- uma identidade própria da IAP com acesso por projeto (hoje a leitura exige login de operador com cadastro assinado pelo Renato);
- guardar as atividades já tratadas do lado da IAP, pela chave `atividade`;
- continuar emitindo ordem só pela Central, que confere assinatura, janela e saldo. O aviso não substitui nenhuma dessas travas.
