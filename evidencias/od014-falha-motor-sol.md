# OD 014 — Falha do Motor no projeto SOL (13/12/2026 10h55) — causa e correção

## O que aconteceu
- Às 10:55:13 (Bahia), pedido nº 2 no projeto `sol`: "Faça um diagnóstico completo do próprio Solutions Estúdio SOL v4…". O estudio-motor aceitou o pedido (POST 200).
- Em segundo plano, a gravação falhou. O erro ficou registrado em `pedidos.erro`: `GitHub 403: Resource not accessible by personal access token … git/refs#create-a-reference`. Status: erro, etapa 1.
- A mensagem mostrada foi a genérica "Não consegui concluir…".

## Causa exata
- O motor (estudio-motor v3, commit 97382be) criava o ramo de trabalho `estudio/pN` em TODO pedido, antes mesmo de ler o projeto.
- A chave do GitHub do motor (fine-grained) só tem permissão de gravação nos repositórios dos clientes. Ela não inclui rf-sistemas/solutions-estudio.
- Como a criação do ramo exige gravação, o diagnóstico (que só precisava ler) foi barrado.

## O motor reconhece o projeto SOL e recebe o contexto certo?
- Sim. O pedido nº 2 foi gravado com `projeto = sol`. O motor busca o projeto pelo id: Solutions Estúdio, código SOL, repositório rf-sistemas/solutions-estudio, arquivo index.html.
- As instruções levam nome, código e versão do SOL. O MR continua com o seu próprio projeto e as suas regras. Não há cruzamento entre os dois.
- **Leitura do repositório SOL:** permitida. Com a chave real do motor:
  - G3: sha do main = 200;
  - G4: leitura do index.html = 200, 94.250 caracteres, rf-versao 4.
- **Gravação no repositório SOL:** NÃO autorizada na chave (é a causa do 403).

## Correção (estudio-motor v4, commit 59075ff; volta = commit 97382be)
1. **O ramo só é criado quando há alteração a gravar.** O pedido novo lê do main. O ajuste continua lendo do ramo já existente (fluxo do MR igual).
2. **Pedido de análise, diagnóstico ou pergunta não altera nada.** O motor só lê e responde.
3. **Mensagem clara quando falta permissão de gravação.** Ela informa o repositório e diz que nada foi alterado.

## Testes
- Verificação de tipos do código: sem erro.
- Função implantada: versão 4 (ezbr e6576853…8609). O código publicado no GitHub contém a correção (G5).
- Passos reais de leitura do SOL com a chave do motor: G3 e G4 = 200.
- MR preservado:
  - o pedido nº 1 (MR, ramo estudio/p1) segue pelo caminho de ajuste, que não mudou;
  - os pedidos novos do MR continuam criando o ramo antes de gravar, e a chave tem permissão no MR.
- Teste de ponta a ponta: exige o login do Renato (a função só aceita o operador). Basta reenviar o pedido de diagnóstico no projeto Solutions Estúdio. Ele reaproveita o pedido nº 2.

## Decisão do Renato
Se o motor também deverá ALTERAR o próprio Estúdio (autoevolução):
- incluir rf-sistemas/solutions-estudio na chave do GitHub do motor, com a permissão Contents de leitura e gravação;
- isso não tem custo.

Enquanto isso não for feito, o SOL fica só com leitura e diagnóstico no motor.

Sem custo novo. pts_hml, pts-hml e mcp-estudio não foram alterados.
