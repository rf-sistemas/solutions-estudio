# Homologar primeiro o ritmo da Central (D7)

**Preparado em laboratório, 25/12/2026. Nada foi aplicado.** Esta etapa vem antes de tudo no `ROTEIRO.md` e não depende dele.

## O que é

O ritmo muda uma coisa: depois de uma conclusão comprovada, a próxima ordem do mesmo agente sai na hora, sem esperar 30 min (D3) ou 10 min (D1). O D3 passa de 2 para até 6 acionamentos por janela. Falha, impedimento, reenvio ou dúvida continuam esperando.

São quatro arquivos de banco, na ordem de `ROTEIRO-RITMO.txt`:

| Passo | Arquivo | Para que serve |
|---|---|---|
| R1 | P-1 (`96d00c1`) | conclusão só vale com recebimento e dentro da validade |
| R2 | ritmo (`ad4908c`) | a regra do intervalo, instalada desligada |
| R3 | conjunto (`2b9e43f`) | ordem do D1 vencida em andamento vira impedida e libera o agente; quem teve impedimento espera |
| R4 | ligar (`ad4908c`) | liga a regra e põe o D3 em 6 por janela |

**Por que não só o ritmo.** A P-1 recusa entrar depois dele: seria preciso desfazer e homologar de novo. E o D3 só libera ligar com o conjunto instalado.

**O que não é preciso:** tela do Maestro, função nova, credencial do GitHub, conector v31, publicação do Estúdio. Nada disso entra ou muda (RT-04).

**Pareceres:** D3 APTO nos três commits (solutions-tests, "Lote 1", 25/12); D5 com os achados fechados.

## Antes

1. Aprovação do Renato com a passkey, citando os quatro arquivos (texto abaixo).
2. **Nenhuma janela aberta.** Os quatro arquivos param se houver.
3. Só leitura, guardar a saída: `96d00c1:…/conferir_antes.sql`; `ad4908c:…/conferir.sql`, itens 1 a 6 em `t`; `c67812e:…/conferir_c8.sql`, linhas 1 a 7 em `t`.
4. Conferir os hashes em `HASHES-RITMO.txt`.

## Instalar

| Passo | Conferir antes do próximo |
|---|---|
| R1 | `2b9e43f:…/conferir.sql`, item 1 em `t` |
| R2 | `ad4908c:…/conferir.sql`, item 9 em `t` |
| R3 | antes de aplicar: `2b9e43f:…/conferir.sql`, itens 1 a 5 em `t`, e mostrar ao Renato o item 6 (ordens do D1 que virarão impedidas em até 2 min). Depois: item 8 em `t` |
| R4 | `ad4908c:…/conferir.sql`, itens 9 e 10 em `t`; `conferir_c8.sql` de novo |

Os itens 1 e 6 do conferir do ritmo passam a `f` depois de R2, e o 3 depois de R4: é o esperado. O R4 gera um aviso "política alterada" no painel, também esperado.

## Homologar

O Renato assina uma janela com o D3 em até 6. Os acionamentos do teste saem dessa janela; o custo registrado por acionamento é zero.

| Teste | Aprovado quando |
|---|---|
| Duas auditorias do D3, a segunda emitida logo após a conclusão da primeira | a segunda é acionada sem esperar 30 min; uma sessão por ordem |
| Duas ordens do D1 em sequência, do mesmo modo | a segunda é acionada sem esperar 10 min |
| Consultas A8 e A9 do D8 (`d67957a:testes-reais-hml/conferencias.sql`) | A8 sem `ACIONADA A MAIS` nem `SESSÃO A MAIS`; A9 sem linhas |

Emitir **uma ordem do D3 por vez**: com duas esperando juntas, a guarda atual segura as duas. Não provocar falha no HML para testar a espera: isso já está provado em laboratório.

Registrar o resultado e a saída dos `conferir`. É esse registro que dispensa repetir a etapa.

## Parar e voltar

- **Parar na hora, mesmo com janela aberta:** `update pts_hml.config set valor = 'false'::jsonb where chave = 'd1_intervalo_por_conclusao';` A espera antiga volta inteira.
- **Voltar tudo, sem janela aberta:** R4, R3, R2, R1, pela terceira coluna de `ROTEIRO-RITMO.txt`. O banco fica como antes; permanecem só os avisos do histórico. **Nunca a volta do R2 antes da do R3**: deixa sobras sem volta pronta.
- Enquanto o ritmo estiver no banco, não reaplicar o S20 nem rodar `d3_despertar_ligar.sql`.

## Depois: instalar o resto sem repetir

- Seguir o `ROTEIRO.md`. No banco, **pular 04, 05 e 06**: aplicar 01, 02, 03 e de 07 a 25. O ritmo continua ligado.
- Antes, conferir que a etapa segue como homologada: `ad4908c:…/conferir.sql`, itens 9 e 10, e `2b9e43f:…/conferir.sql`, itens 1 e 8, em `t`. Não rodar de novo os "ANTES" do 04.
- O banco final é o mesmo da ordem antiga (RT-08). Nenhum passo posterior muda as peças do ritmo (RT-09). Se alguém repetir 04, 05, 06 ou o ligar, o banco recusa e nada muda (RT-11).
- **Na volta do resto**, pular 06, 05 e 04: o ritmo fica no ar como homologado (RT-12). Ele só sai por decisão própria, no fim.
- As guardas novas do D1 (`guarda-simultaneidade`) não fazem parte desta etapa.

## Texto para a aprovação

Em `atividade.html`, "emitir ordem": para o D1, tipo `informar`, classe "alteração aplicada em homologação (só Renato)", tarefa `TSK-20261223-PYGHAP`. A assinatura só registra; quem aplica é a pessoa que o Renato autorizar.

```
[finalidade: homologar-ritmo] APROVO aplicar no HML, sem janela aberta, nesta ordem, parando na primeira recusa:
1) p1_conclusao_guarda.sql sha256 60c0ccda32f087e231419f8ffaa0fe3aeb121373ebccde145b8c08bab85e3c7a
2) ritmo.sql sha256 785efd0b435c4eb43c5b2db0a77a2fb667667bb7fafadc81a398f4d4f1cc8889
3) conjunto.sql sha256 752dad3eb05bf6116deceae60097dcca2469dee7ea3f655ba8975bd2f5b7b29e
4) ligar.sql sha256 767a8c4f3eed637acc62bf59fc37c111e67d03626b54255fe7c903d334db73fd
D3 até 6 acionamentos por janela; próxima ordem logo após conclusão válida e com o agente livre; espera mantida em falha, reenvio ou dúvida. Tetos, custo, canal e escopo não mudam. Não autoriza nenhum outro passo.
```

## Provas

`testes/ritmo.sh`, PostgreSQL 17.12 descartável, com o C-8 instalado: **15 de 15** (`evidencias/ritmo-pg17.txt`). Só a ordem nova e a soma foram ensaiadas; o comportamento do ritmo já tinha sido aprovado e não foi repetido. Não testado: HML, agendador e rotinas reais.
