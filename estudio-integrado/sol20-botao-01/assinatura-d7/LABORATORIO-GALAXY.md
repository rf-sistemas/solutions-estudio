# Laboratório da assinatura no Galaxy Tab S9

Pedido do Renato de 22/12, 15:50Z: ter um endereço que funcione, a partir do commit 44cbce6, para testar a aprovação e a autorização pelo Galaxy Tab S9.

A integração é a da entrega 44cbce6, sem mudança:
- tela de assinatura do D7 @f1644d3;
- Central do D4 @f977c0e;
- fluxo do D8.

Este pacote acrescenta só uma página inicial numa porta fixa e o script que sobe tudo. Ele não repete os testes S-01..S-08. Nada é publicado de verdade e nada gera despesa.

## Por que não há um endereço direto da sessão do D8

O laboratório roda num contêiner em nuvem que **não aceita conexões de fora**. Por isso o Galaxy não alcança esse contêiner.

O laboratório também não pode virar uma página estática. Ele precisa de três peças vivas:
- o Postgres descartável com o SQL do D4;
- o servidor pts-hml do D4;
- o git local, para a junção simulada.

## Página inicial (`/`)

- Mostra a situação do piloto e os horários dos cinco passos: aprovação, autorização, início da publicação, main e site.
- **Abrir a assinatura**: abre a tela do D7. Toque em "Assinar com passkey" e depois em "Digital reconhecida". A passkey é a chave fictícia do D4.
- **Publicar no laboratório**: aparece depois da autorização. Faz a junção simulada ao main do git local, a comprovação pela Central do D4 e a conferência do site do laboratório.
- **Começar de novo**: cria um piloto novo, com banco novo.

## Opção A0: Codespace que sobe sozinho (sem digitar comandos)

O ramo tem `.devcontainer/laboratorio-galaxy/devcontainer.json`:
- ao **criar** o Codespace, ele roda `bin/preparar-codespace.sh`;
- a **cada início**, inclusive depois de parar por inatividade, ele roda `bin/iniciar-codespace.sh`, que sobe o laboratório em segundo plano na porta 8080;
- a porta 8080 é encaminhada como **privada** e abre sozinha no navegador.

Passos, todos por toque:
1. Abra <https://codespaces.new/rf-sistemas/solutions-estudio/tree/claude/d8-assinatura-maestro-d4?devcontainer_path=.devcontainer/laboratorio-galaxy/devcontainer.json> e toque em "Create codespace". Use a máquina de 2 núcleos.
2. Espere de 6 a 8 minutos na primeira vez. O navegador abre `https://<nome>-8080.app.github.dev/`, a página inicial do laboratório.
3. Se a aba não abrir sozinha, use a aba **Portas** do editor e toque no endereço da porta 8080.

Um Codespace criado antes deste arquivo, sem a configuração, não sobe sozinho. Apague o antigo em <https://github.com/codespaces> para não pagar duas máquinas.

## Opção A: GitHub Codespaces com comandos

O Codespaces dá um endereço https que abre no Galaxy de qualquer lugar.

Custo:
- Fica dentro da cota gratuita da conta pessoal do GitHub.
- O limite de gastos padrão do Codespaces é US$ 0, então não há cobrança.
- Pare o Codespace ao terminar.

Passos:

1. No computador ou no próprio tablet, abra <https://codespaces.new/rf-sistemas/solutions-estudio/tree/claude/d8-assinatura-maestro-d4> e crie o Codespace (2 núcleos bastam).
2. No terminal do Codespace, rode:
   ```bash
   bash estudio-integrado/sol20-botao-01/bin/preparar-codespace.sh     # 1ª vez, ~3 min: Postgres 16 + Chromium
   bash estudio-integrado/sol20-botao-01/bin/laboratorio-galaxy.sh     # ~1 min até "no ar"
   ```
3. Na aba **Portas**, a porta 8080 aparece com o endereço `https://<nome>-8080.app.github.dev/`.
   - Se ficar **Privada**, só abre no Galaxy com o navegador logado no GitHub do Renato. É a forma mais segura.
   - Se for preciso, mude para **Pública**. Os dados são todos fictícios.
4. Abra esse endereço no Galaxy.

## Opção B: computador do Renato, na mesma Wi-Fi do Galaxy

Requisitos do computador: Linux ou macOS (ou WSL) com Node 22.18+, git e Postgres 16 (`PGBIN` aponta para os binários). O Playwright é instalado por `preparar-codespace.sh` ou com `PLAYWRIGHT=`.

Passos:

1. Rode `bash estudio-integrado/sol20-botao-01/bin/laboratorio-galaxy.sh`. O script mostra `http://<ip-do-computador>:8080/`.
2. O endereço é http na rede local. Nele, o Chrome do Galaxy bloqueia o cálculo de SHA-256 que a tela do D7 usa. Para liberar, faça uma vez no Galaxy:
   - abra `chrome://flags/#unsafely-treat-insecure-origin-as-secure`;
   - informe `http://<ip-do-computador>:8080`;
   - escolha Enabled e reinicie o Chrome.

## Variáveis

| Variável | Padrão | Para que serve |
|---|---|---|
| `GALAXY_PORTA` | 8080 | porta da página inicial |
| `GALAXY_HOST` | 0.0.0.0 | interfaces em que o servidor escuta |
| `D4C` | f977c0e | versão da Central do D4 |
| `PGBIN` | /usr/lib/postgresql/16/bin | binários do Postgres |

Ctrl+C encerra o servidor e apaga o banco descartável.

## Conferido no D8 (22/12)

O piloto foi montado pela página inicial, aberto em 1205×753 com toque e percorrido assim:
1. aprovar;
2. autorizar;
3. "Publicar no laboratório".

Resultado:
- a página inicial mostra os cinco horários em ordem;
- a tela do D7 mostra "Publicação concluída… na versão 2037d02";
- não houve erros na página.
