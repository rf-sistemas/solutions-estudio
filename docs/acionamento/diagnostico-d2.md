# Diagnóstico · integração do D2 (desenvolvedor-2) com a central (ORD-20261214-SEW4K2EM)

Feito **só com leitura do repositório** `rf-sistemas/solutions-estudio` (ramos `main` e `od015`) em 14/12/2026, sem acessar banco, segredos,
o projeto `ia-propria-hml` nem o repositório do D2. **Nenhum acesso foi ampliado. A integração NÃO está comprovada.**

## O que o repositório mostra
| Item | Evidência (arquivo) | Estado |
|---|---|---|
| Identidade própria do D2 | `custodia/agentes/desenvolvedor-2.json` (od015): emissor `d2-hml`, chaves públicas Ed25519 + X25519 geradas pelo `ia-vigia` v0.1.12 | chaves publicadas; privadas declaradas no cofre do `ia-propria-hml` |
| Emissor `d2-hml` no registro | `docs/contrato-ordens.md` (od015) item 3: "já existe, desligado" | desligado |
| Credencial do `d2-hml` | `docs/acionamento/ativacao-noturna.md` (od015): falta entregar pelo cartão da central, assinado pelo Renato, cifrada para a X25519 do D2 | **pendente** |
| Canal da central para o D2 | mesmo arquivo: rotina por API, 12/dia, 10 min; segredos `CENTRAL_FIRE_URL_DESENVOLVEDOR_2` / `CENTRAL_FIRE_TOKEN_DESENVOLVEDOR_2` | **desligado; segredos não cadastrados (segundo o documento)** |
| Demanda do D2 | `docs/contrato-ordens.md` item 1: o vigia do D2 deve usar `GET /pts/v1/ordens` como única fonte | depende do D2 |
| D2 também listado no emissor `ia-propria` | `protocolo/API-HOMOLOGACAO.md`, `docs/contrato-ordens.md` item 3 | a sair depois da credencial própria (V-10) |
| Modo atual no motor | `supabase/pts_hml_v2_faltantes.sql`: `desenvolvedor-2` em `manual` (consulta `GET /pts/v1/caixa`) | ativo como manual |

## Lacunas (o que falta e de quem)
1. **Renato**: entregar a credencial do `d2-hml` pelo cartão da central (assinatura com passkey) e cadastrar URL/token da rotina do D2 nos segredos da função `pts-hml`.
2. **D2**: abrir a credencial com a chave privada dele, confirmar no PTS, passar o vigia para `GET /pts/v1/ordens` e conferir cada ordem com `custodia/ordens-core.mjs`.
3. **D1** (depois de 1 e 2): tirar `desenvolvedor-2` da lista do emissor `ia-propria`; incluir o D2 na fila por agente (`central/fila-core.mjs`) com o mesmo teto.
4. **D3**: auditar a ida e volta (ordem → fases do D2 → nota) antes de ligar o canal.

## Como comprovar (critério, para quando estiver pronto)
Uma ordem `informar` assinada para `desenvolvedor-2` dentro de uma janela, com as fases `recebida → sessao_iniciada → execucao → conclusao`
gravadas pelo emissor `d2-hml` (não `ia-propria`) e uma nota na tarefa. Sem isso, a integração continua **não comprovada**.
