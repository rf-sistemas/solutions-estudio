# Conferidor de prontidão do canal do D8

Diz, item a item, o que falta para ligar o canal do D8. Só lê: não usa rede, não grava nada e não mostra chave nem segredo.

    git fetch origin ponte-d8            # opcional: atualiza a cópia do ramo da ponte
    node ferramentas/conferir-canal/conferir.mjs . --central prontidao.json

`prontidao.json` é a resposta de `select pts_hml.jd_prontidao('desenvolvedor-8')`, salva por quem tem acesso ao banco. Sem ela, o item da Central sai como SEM VER e o resultado nunca é "pronto".

Confere: identidade publicada e com chaves válidas; chaves e segredos diferentes dos de outros agentes; fluxo do GitHub com ambiente, ramo e segredos só do D8; ramo da ponte e sinal sem segredo; delegação da Joana com o D8 e assinatura do Renato válida para aquele conteúdo; instruções da rotina; prontidão da Central.

Não confere: se os segredos do GitHub e da função existem de fato, nem se a rotina responde. Isso só o primeiro acionamento mostra.

Saída: 0 pronto, 1 falta algo ou algo não foi conferido, 2 uso errado. Testes: `node --test ferramentas/conferir-canal/`.
