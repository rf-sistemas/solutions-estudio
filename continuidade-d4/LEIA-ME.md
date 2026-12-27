# Continuidade da Joana Nativa com a memória única (D4, 27/12/2026)
Ordem do Renato de 27/12/2026: conversar com a Joana sem repetir contexto, em conversa nova e entre o Estúdio e o ChatGPT. HML e laboratório, sem despesa, sem tocar na correção de autonomia do D1.

## O que faltava
1. Conversa nova começava vazia: a Joana recebia só o protocolo atual.
2. Os pedidos do Renato entram no projeto `teste`; memória e busca de `sol`, `rfl`, `mr` e `iap` não chegavam a ele.
3. A resposta rápida não registrava proposta de memória.
4. O que a Joana do ChatGPT registrava não aparecia no Estúdio, e vice-versa.
5. Repetição só era percebida com o texto idêntico, letra por letra.

## Peças
- `sql/continuidade.sql`: porta `public.joana_continuidade` (`contexto`, `registrar`), trilha imutável `joana_memoria.capturas`, e o acréscimo em `public.joana_memoria_mcp` (a porta que o ChatGPT já usa; o MCP não é reinstalado). Nasce desligada.
- `funcao/continuidade.mjs`: envolve as dependências de `atender()`. Nenhum arquivo da nativa muda, só duas linhas do `index.ts`, postas por `funcao/encaixar.mjs`.
- Sem chamada a mais ao modelo. O pedido cresce até cerca de 12 mil caracteres (uns 4 mil tokens de entrada; US$ 0,0008 por mensagem no gpt-5.4-nano), dentro do teto já existente.

## Regras
- A proposta é registrada sozinha e fica PENDENTE. Só o Renato aprova. A Joana avisa no fim da resposta.
- A prova é a frase dele naquela mensagem. Número que ele não disse e dado sensível não entram.
- Mesma ideia, mesmo com outra ordem de palavras, não vira segunda proposta. Mudança de cor, número, negação ou alcance vira proposta nova, ligada à anterior.
- Histórico nunca autoriza ordem, janela ou despesa. Só o titular recebe a continuidade.
- Porta desligada ou fora do ar: resposta igual à de hoje.

## Instalar, ligar e voltar
1. `psql -1 -v ON_ERROR_STOP=1 -f sql/continuidade.sql`; 2. função: `node funcao/encaixar.mjs <função publicada> <destino>` e publicar o destino; 3. `sql/ligar.sql`.
- Desligar: `sql/desligar.sql` (imediato). Volta completa: `sql/continuidade_volta.sql` (a porta do ChatGPT volta idêntica; as propostas do Renato ficam).
- **D1:** ao publicar a próxima nativa, rode `encaixar.mjs` sobre a sua pasta. Publicar sem isso não quebra nada, só retira a continuidade do Estúdio.

## Testes
`testes/rodar.sh` (conversas), `reinicio.sh`, `defeitos.sh`, `regressao-d1.sh`. Resultados em `evidencias/`. Função, memória, busca, painel, canal e Central são os reais, em PostgreSQL descartável; o texto do modelo é roteiro.
`RA-1` da suíte do D1 falha igual com e sem esta peça: a função publicada é mais nova que aquela suíte.

## Limites
- As conversas do ChatGPT não podem ser lidas; só chega o que a Joana de lá registra (memória, demanda, comentário).
- A mesma ideia dita com palavras diferentes pode virar segunda proposta, marcada como relacionada quando há palavras em comum.
- Um "sim" sozinho não gera proposta.
- Achado antigo, fora desta entrega: a busca de longo prazo filtra por projeto, não por pessoa. Outro usuário do mesmo projeto pode receber trecho de conversa do Renato.
