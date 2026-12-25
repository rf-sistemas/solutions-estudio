# Central de acionamento do Estúdio (OD 016) — homologação

Objetivo: os três desenvolvedores trabalham sozinhos, coordenados pela Joana, **sem o Renato no meio** e **sem consumo à toa**.
Atende ao parecer do D3 sobre o vigia do D2 (GWT7AE, evento 28).

## 1. Como funciona

```
Renato (painel, login)  ─┐
                         ├─► ORDEM selada no registro ──► central aciona o agente (só se houver ordem)
Joana (MCP, delegação) ──┘        (pts_hml.ordens)              │
                                                                 ▼
                     agente busca a ordem com a PRÓPRIA credencial, confere o selo e registra as fases:
                     recebida → sessão iniciada → execução → (impedimento) → conclusão
                                                                 │
                     painel de atividade real (Renato e Joana) ◄─┘   ordem_atividade: imutável
```

- **Ordem**: só nasce por duas portas.
  - Painel do Renato.
  - Ferramenta `ordem_emitir` da Joana. Ela é conferida contra a **delegação** (agentes e tipos permitidos, teto por dia e teto por agente).
  - Nota de memória **não** é ordem (V-02).
  - Cada ordem recebe um selo HMAC com uma chave que nasce no cofre e não sai do banco. Se o selo não confere, o agente não executa.
- **Acionamento**: só por evento (ordem nova, ou retomada). Nunca há rodada vazia (V-11).
  - Cada canal tem intervalo mínimo (padrão de 10 min) e teto diário (padrão de 12).
  - A resposta do gatilho é lida a cada 2 min; 401, 429 ou 5xx vira atividade "acionamento_falhou" (V-03).
- **Dono e continuidade**: só o emissor que tem o agente na lista registra as fases.
  - Ordem acionada sem "sessão iniciada" em 20 min vira **impedimento** automático (V-04/V-05).
  - Ordem impedida volta a correr com **retomar** (V-07).
- **Painel de atividade real**: `GET /pts/v1/painel/central` (Renato) e `central_atividade` (Joana) mostram cada ordem com todas as fases e a situação de cada canal (cofre pronto, acionamentos em 24 h).

## 2. Identidade e credenciais de cada agente

| Agente | Fala com o registro como | Canal de acionamento | O que falta |
|---|---|---|---|
| D1 (`dev1-claude`) | emissor `dev1-claude`, pela ponte v2 (pedido assinado e cifrado) | rotina do Claude Code com gatilho por API, **só o repositório solutions-estudio, sem conectores** | Renato criar a rotina, guardar URL e token no cofre e gravar as chaves do D1 no ambiente da rotina (ver 4.1) |
| D2 (`desenvolvedor-2`) | hoje pelo emissor `ia-propria` (igual à IAP); emissor próprio `d2-hml` criado e desligado (V-10) | rotina do D2 (a dele) | D2 trocar a demanda por memória pela **ordem da central** e reduzir os conectores (V-01). Ativar o `d2-hml` com credencial entregue cifrada |
| D3 (`desenvolvedor-3`) | emissor `d3-hml` (já existe, só leitura e auditoria) | **consulta**: workflow agendado 1x/dia no solutions-tests + disparo manual, sem custo | (opcional) token do GitHub só para disparo |
| Joana | hoje entra no MCP com o login do Renato pelo cliente OAuth do ChatGPT | — | login próprio da Joana (ver 4.4) |

Regra para credencial nova: gerada no banco ou no navegador do Renato e **entregue cifrada** para a chave pública do agente. Nunca por chat.

## 3. Delegação do Renato para a Joana (vigente em homologação)

- Pode acionar: dev1-claude, desenvolvedor-2 e desenvolvedor-3.
- Tipos de ordem: executar, revisar, auditar, informar e parar.
- Tetos: 30 ordens por dia; 12 por agente por dia.
- **Não pode**: produção, publicação em produção, decisões do Renato, credenciais, despesas e provedores pagos.
- Mudar a delegação é decisão do Renato. Quando a passkey estiver fixada, a delegação passa a ser assinada por ela.

## 4. Passos de ativação (homologação, sem despesa)

### 4.1 D1 autônomo (permissões restritas)
1. Na web do Claude Code, criar uma rotina com **gatilho por API**:
   - repositório: só `rf-sistemas/solutions-estudio`;
   - **nenhum conector**;
   - instruções: as do arquivo `docs/acionamento/dev1-rotina.md`.
2. Gerar o token da rotina.
3. No cofre do Supabase (painel do Supabase → Vault), gravar dois segredos:
   - `central_fire_url:dev1-claude`;
   - `central_fire_token:dev1-claude`.
4. No ambiente da rotina, gravar as chaves do D1 como variáveis de ambiente (`PONTE_DEV1_ASSINATURA`, `PONTE_DEV1_CIFRA`, `PONTE_DEV1_PEDIDO`).
   - Elas são geradas no navegador do Renato pela tela "credencial do agente" (a preparar; imagem antes de publicar). Nunca passam por chat.
5. O D3 confere e o Renato liga o canal: `canais.ativo = true`.

### 4.2 D2
- O vigia do D2 passa a tratar como demanda **somente** ordens da central (`GET /pts/v1/ordens` com selo conferido). Isso resolve o V-02.
- O D2 restringe os conectores da tarefa dele (V-01).
- A central aciona o /fire dele só quando houver ordem, o que resolve V-11 e V-03.

### 4.3 D3
- Workflow no solutions-tests, agendado 1x/dia, só leitura, mais disparo manual.
- A central marca o D3 como "consulta": ele busca as ordens sozinho, sem token novo.

### 4.4 Joana ativa sem o Renato no ChatGPT
- Hoje a Joana só trabalha quando alguém abre a conversa com ela no ChatGPT.
- O caminho oficial para rodar sem ninguém são os **workspace agents** do ChatGPT:
  - rodam na nuvem, por agenda ou acionados por API;
  - usam MCP próprio, com "conta do agente" (conexão própria);
  - disponíveis em Business, Enterprise, Edu e Teachers (prévia).
- Com isso:
  - a Joana vira um workspace agent conectado ao `mcp-estudio` com **login próprio** (`joana@…`), o que lhe dá identidade própria;
  - roda por agenda curta ou é acionada pela central quando uma ordem conclui ou trava.
- **Depende do plano do ChatGPT do Renato.** Se não for Business ou superior, isso vira despesa, e por isso não foi feito.
- Alternativa sem custo: a central segue distribuindo e registrando sozinha. A Joana revisa o painel de atividade quando é aberta.

## 5. Reversão
- `supabase/procedimentos/od016_volta_central.sql`.
- pts-hml volta à v2.7 (cea1201).
- mcp-estudio volta à v2.1 (882ae3c).
