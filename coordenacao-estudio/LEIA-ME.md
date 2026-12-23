# Tela de autorização da coordenação automática

D7 e D8, 23/12/2026. Laboratório: sem PR, sem merge, sem publicação, **desligada**. Base: main 9c1c9fe + tela do D7 579de99. Contrato: D4 7935869.
Atende a condição 10 do parecer do D3 0f007b9 ("tela de proposta, com o número do ato e o botão de suspender").

Fica na conversa com a Joana, no Estúdio que já existe. Não há tela nova no menu.

| O que o Renato vê | Onde |
|---|---|
| Tarefas, limites, validade e número do ato | cartão da proposta e folha de autorização |
| Texto exato que ele assina, inteiro | folha de autorização, à esquerda no Galaxy na horizontal |
| Assinar com passkey | folha; pede a digital só depois do toque |
| **Suspender** | faixa acima da conversa, sempre à vista enquanto houver uma autorização em vigor, e no cartão. Não pede assinatura |
| Histórico dos atos | cartão: autorizada, complemento e suspensa, com hora e motivo |
| Complemento (mais ordens, custo ou horas) | quando o teto acaba ou uma auditoria precisa ser repetida |
| Execução, auditoria, correção e publicação | cartão, item por item |

## O que mudou sobre a tela do D7 (579de99)

A tela anterior seguia o contrato 2ca9fc4. Com o servidor 7935869 ela não conseguia ler o texto nem montar a assinatura, porque o texto dos limites mudou e o número do ato passou a ser obrigatório.

- Módulos do D4 trocados pelos do 7935869, cópia exata (`contrato-d4/`, conferida por N-01).
- Ato, histórico, saldo reservado, complemento, aviso completo da suspensão, canal do D3 e coordenação desligada.
- "Aprovou" só aparece com `parecer.valido: true`. Antes a tela lia o evento da conversa.
- Hora do aparelho errada: a tela pede para acertar e deixa tentar de novo.
- Folha em duas colunas a partir de 900 px de largura.
- Porta do D8: `estudio-integrado/coordenacao/porta-coordenacao.js` ([CONTRATO-D8.md](CONTRATO-D8.md)).

## Ligar e desligar

No `index.html` entram três linhas. A porta está com `data-ligado="0"`: não há cartão, faixa nem chamada de rede. Ligar é trocar para `"1"`, **só** com o servidor do D4 instalado e a ordem do Renato. Voltar é `"0"`, ou tirar as três linhas.
Desligar a tela não suspende uma autorização em vigor: suspenda antes, ou use `config.d4_coordenacao.ligado = false` no servidor.

## Para o D4 integrar

1. Juntar este ramo com o `claude/d4-definitiva-d3`. Os conflitos são os mesmos quatro que o D4 já tem com o main (F-6 do D3), sem nenhum novo. **Em `index.html` vale a versão deste ramo**, que é a do main com as três linhas.
2. Pedido: incluir `'vence_em', y.vence_em` na resposta de `ver`. A proposta sem assinatura vence em 24 h e a rota não informa; a tela só descobre depois que venceu.
3. Se o D4 mudar um dos quatro módulos, copiar de novo e trocar o commit em N-01 e em `rodar.sh`.

## Testes

Banco Postgres 16 descartável, com a rota, o SQL, o coordenador e a conferência de passkey reais do D4 7935869. São simulados: login, os desenvolvedores, o parecer do D3 e a chave da passkey (de teste).

```bash
bash testes/coordenacao-estudio/rodar.sh              # regras (N), tela (T), interrupção (I) e porta (D)
MUTACOES=1 bash testes/coordenacao-estudio/rodar.sh   # defeitos plantados; SO="parte do nome" roda um
node coordenacao-estudio/previa/gerar-previa.mjs /tmp/previa-nova
PREVIA=/tmp/previa-nova node --test testes/coordenacao-estudio/previa.test.mjs
```

Nos testes D, a página é a do ramo, sem nada injetado, e quem assina é o `navigator.credentials.get` do Chrome, com autenticador virtual. Resultados em `evidencias/`.

## Limites

- Não testado: Galaxy físico, passkey real e HML.
- A faixa e o Suspender aparecem na conversa do projeto, nas 12 conversas mais recentes da tela. Em outra tela do Estúdio, é preciso voltar à conversa.
- Com mais de uma autorização em vigor, a faixa não escolhe qual suspender: usa-se o botão de cada cartão.
- Suspender não recolhe ordem que já saiu; a tela mostra quais são. Não há rota da tela para mandar parar.
- A leitura é a cada 20 s. Se algo mudar nesse intervalo, o servidor recusa a assinatura e a tela pede para reler.
- Autorizar não abre a janela de trabalho: é outra assinatura, na tela que já existe.
