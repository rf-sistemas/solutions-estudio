# Teste no tablet e assinatura única das janelas autônomas

**Laboratório, 26/12/2026. Nada foi publicado, instalado, ligado ou assinado.** Autor: D7. Complementa o `ROTEIRO.md`.

Tela: `assinatura-delegacao/central.html`, commit `97f9eaa`. Aparelho: Galaxy Tab S9, Chrome, com a passkey já cadastrada do Renato.

## O que pode ser feito hoje e o que espera

| Parte | O que testa | Pode começar |
|---|---|---|
| A. Prévia | leitura, toque e entendimento da tela, com digital simulada | Já. Não toca na Central |
| B. Passkey real, com as janelas desligadas | login, passkey do aparelho, registro da assinatura | Depois da instalação desligada, autorizada pelo Renato |
| C. Ligar e acompanhar | a Joana abrir a janela e acionar | Depois da correção do R-1 pelo D4 e do parecer do D3 |

A passkey só funciona no endereço `https://rf-sistemas.github.io`. Por isso a parte B exige a tela publicada; na prévia, a digital é simulada.

## Quantas assinaturas

| Situação | Assinaturas |
|---|---|
| Capacidade continua em 24 por desenvolvedor em 24 horas | **Uma**: a delegação |
| Capacidade muda para 50, 100 ou 200 (ou volta para 24) | **Duas**: primeiro a capacidade, depois a delegação |
| Mudar desenvolvedor, limite, projeto ou validade | Uma, que substitui a anterior inteira |
| Revogar | Nenhuma |
| Trocar a passkey cadastrada | A delegação deixa de valer; assinar outra |

**Recomendação: ficar em 24 e assinar uma vez só.** 24 já é o número de hoje. Quem quiser subir depois assina as duas naquele dia. Os números 24, 50, 100 e 200 são de **cada** desenvolvedor, não a soma.

**Assinar com as janelas ainda desligadas.** A assinatura fica guardada, nada abre e nada é acionado. Ao ligar, a mesma assinatura passa a valer, sem outra digital (TL-08). Assim o teste da passkey real já é a assinatura definitiva.

**Quem marcar na primeira assinatura: só D1 e D3.** É a condição 5 do parecer do D3 (SVAK8V9G). D4 a D8 entram depois do cadastro, do conector e da prontidão deles; incluí-los é outra assinatura, com os limites aprovados de 4 por janela e 6 em 24 horas.

**Os 6 por janela do D3 vêm do Lote 1.** Antes dele, a tela propõe 2 por janela e 6 em 24 horas para o D3. Quem quiser os 6 já aprovados na mesma assinatura instala o Lote 1 antes; senão, será preciso assinar de novo.

## Parte A. Prévia, cerca de 10 minutos

Link privado, na conversa do Renato com o D7. Trocar de situação no seletor do alto.

| # | Fazer | Esperado |
|---|---|---|
| A1 | Abrir com o tablet deitado e depois em pé | Tudo cabe na largura, sem rolar para o lado |
| A2 | "Primeira assinatura": marcar D1 e D3, projetos "Todos", validade "Permanente" | O botão diz **"Assinar com a digital"** |
| A3 | Tocar em − e + nos números do D1 | O número muda no primeiro toque e o resumo acompanha |
| A4 | Tocar em 50, na capacidade | O botão passa a **"1 de 2: assinar a capacidade"** e aparece o aviso dos créditos extras |
| A5 | Voltar para 24 | O botão volta a "Assinar com a digital" |
| A6 | Abrir "Texto exato da assinatura" | Mostra os desenvolvedores e números marcados e termina em `ate permanente` |
| A7 | "Em vigor, janelas abertas": tocar em "Revogar agora" e depois em "Voltar" | Pede confirmação; "Voltar" não muda nada |

Anotar qualquer texto que não fique claro. Mudar a tela agora não custa nada; depois da assinatura, custa outro ensaio.

## Parte B. Passkey real, com as janelas desligadas

### Antes, conferido por quem instala

- [ ] Renato autorizou esta instalação, com data e hora.
- [ ] Banco: passkey no banco, `janelas_delegadas.sql` do commit aprovado do D4 e `conferir.sql` com tudo `t`. `jd_delegacao` com `"ligado": false`.
- [ ] Função `pts-hml`: a montagem `completa-jj` do D1, com o canal direto do D3 conferido antes e depois.
- [ ] Tela publicada com `data-ligado="1"`, **depois** do banco e da função. Fora dessa ordem, a tela não deixa assinar: responde "ainda não tem as janelas delegadas instaladas" ou "erro 500" (TL-07).
- [ ] Nenhuma janela assinada pelo Renato aberta, se a capacidade for mudar.
- [ ] Créditos extras da conta Claude desligados, conferidos pelo Renato em https://claude.ai/settings/usage.
- [ ] Pelo menos 2 minutos depois da função no ar, para a Central medir a prontidão. Antes disso, a tela mostra "sem conferência recente" em todos.

### No tablet

| # | Quem | Fazer | Esperado |
|---|---|---|---|
| B1 | Renato | Entrar no Painel de Homologação (`homologacao.html`) e, **na mesma aba**, abrir a tela da delegação | A tela lê a Central. Em outra aba, pede para entrar primeiro |
| B2 | Renato | Conferir D1 e D3 | Sem aviso amarelo de falta. Com aviso, parar e resolver antes |
| B3 | Renato | Marcar D1 e D3, projetos "Todos", validade "Permanente", capacidade em 24 | Botão "Assinar com a digital". Se disser **"1 de 2"**, a capacidade foi mudada: voltar para 24 |
| B4 | Renato | Abrir "Texto exato da assinatura" e ler | Só D1 e D3, os números da tela, `projetos *`, `custo 0`, `ate permanente` |
| B5 | Renato | Tocar em assinar e **cancelar** a digital | "A assinatura foi cancelada ou o tempo acabou. Nada mudou." |
| B6 | Renato | Tocar de novo e **confirmar** a digital | Aparece "Permanente, até você revogar" e o aviso de que as janelas estão desligadas na Central |
| B7 | D1 | `select public.joana_janelas('situacao', '{}')` | **Uma** delegação, nenhuma capacidade nova, nenhuma janela aberta, nenhum acionamento |
| B8 | Renato | Fechar e abrir a tela | A mesma delegação aparece |

**A assinatura única termina aqui.** Não repetir para "garantir": se a tela disser que não sabe se registrou, tocar em enviar de novo, que usa a mesma assinatura e não duplica (TL-04).

### Parar e não insistir se

- a tela pedir uma segunda digital sem a capacidade ter mudado;
- o texto exato tiver alguém ou algum número que o Renato não escolheu;
- aparecer "não reconheceu a assinatura" com a digital certa: a passkey do banco não é a do tablet;
- surgir janela ou acionamento com a peça desligada.

Volta: "Revogar agora" na tela e `data-ligado="0"`.

## Parte C. Ligar e acompanhar

**Bloqueada hoje.** O D3 proibiu o `ligar.sql` até o D4 corrigir o R-1: a ordem que espera uma tarefa de mais de 60 minutos fica parada.

### Antes

- [ ] R-1 corrigido pelo D4, com parecer do D3, e a versão corrigida instalada.
- [ ] Vigia ligada (`vigia_ligar.sql`): é ela que avisa ordem parada com o agente sem janela.
- [ ] `jd_prontidao` do D1 e do D3 sem faltas.
- [ ] Renato autorizou ligar, com data e hora. Joana, D1 e Renato presentes.

| # | Quem | Fazer | Esperado |
|---|---|---|---|
| C1 | D1 | `ligar.sql` | Sem ordem pendente, nenhuma janela abre |
| C2 | Joana | Emitir **uma** ordem `informar` ao D1 | Em até 4 minutos a janela do D1 abre sozinha e sai **um** acionamento |
| C3 | Renato | Olhar a tela | "Aberta até…", com 1 acionamento usado |
| C4 | Joana | Emitir outra ordem com o D1 trabalhando | Espera e sai quando a primeira termina, respeitado o intervalo do canal |
| C5 | Joana | Emitir uma ordem ao D3 | Janela própria do D3, sem mexer na do D1 |
| C6 | D1 | Ensaiar o R-1: tarefa de mais de 60 minutos com outra na fila | A segunda sai sozinha |
| C7 | Ninguém | Esperar 60 minutos sem trabalho | As janelas fecham sozinhas |
| C8 | Renato | "Revogar agora", ainda com uma ordem na fila | Janelas da Joana fecham; a ordem na fila espera; nada novo sai |

O C8 encerra a delegação. Para continuar operando depois dele, o Renato assina de novo. **Para manter a assinatura única, trocar o C8 por `desligar.sql`**, que também fecha as janelas da Joana e guarda a assinatura; o "Revogar" já está provado em laboratório (TL-03).

**Desligar na hora** (`desligar.sql`) se: a mesma ordem sair duas vezes; abrir janela para quem não foi marcado; passar do limite assinado; a Joana mexer em janela assinada pelo Renato; houver qualquer cobrança.

## Joana nativa r9

A assinatura **não depende** da r9 (`a034ff0`). As janelas valem para ordens emitidas por qualquer caminho aprovado.

A r9 pode ser instalada desligada antes ou depois. O que ainda não existe é o encaixe das janelas nela: os patches feitos para a r5 e a r7 não entram na r9, e o D1 precisa refazê-lo. Sem ele, a r9 não abre janela ao encaminhar nem entende "abra a janela" na conversa. Pausar, retomar e reduzir limite também dependem desse encaixe, porque a tela não tem esses botões.

**Não juntar os dois ensaios.** O piloto da r9 pede a janela assinada pelo Renato, com a tarefa no escopo. Janela assinada por ele prevalece sobre a da Joana e confundiria o resultado da parte C.

## Evidências a guardar

Foto da tela em B4, B6 e C3; código da delegação; saída de `conferir.sql` e de `select public.joana_janelas('situacao', '{}')`; horário de cada passo; quantidade de acionamentos antes e depois; confirmação dos créditos extras desligados.

## O que o laboratório provou

`tela.sh`, 9 de 9, com a tela `97f9eaa`, a função que o D1 montou rodando em Deno, o login do painel e o banco do D4 `a20218d`, nos dois formatos do tablet:

- TL-01 uma digital em 24, janela aberta sozinha e um acionamento;
- TL-02 duas digitais ao mudar para 50, e dedo recusado na segunda;
- TL-03 revogação sem digital;
- TL-04 resposta perdida sem duplicar;
- TL-05 passkey de outra pessoa recusada;
- TL-06 sem login, login vencido, outra pessoa e credencial de agente recusados;
- TL-07 instalação fora de ordem não deixa assinar;
- TL-08 assinar desligado e ligar depois com a mesma assinatura;
- TL-00 o pacote D4 a D8 entra na mesma função, com o canal do D3 idêntico.

**Simulados:** digital do aparelho, login do Supabase, acionamento e relógio. **Falta provar:** passkey real, tablet físico, HML e 24 horas seguidas.
