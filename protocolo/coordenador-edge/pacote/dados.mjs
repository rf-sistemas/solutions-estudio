// Gerado por montar.sh: Registro de agentes e escopo do D7, commit 6e2cadf, sem mudança.
export const registroReal = [
 {
  "versao": "REGISTRO-AGENTES/2",
  "id": "desenvolvedor-2",
  "apelido": "D2",
  "papel": "executor",
  "situacao": "suspenso",
  "emissor_pts": "d2-hml",
  "identidades": [
   {
    "nome": "d2-hml",
    "estado": "nao_declarada",
    "assinatura_ed25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAhAG1UtaRSa6b5ojNRSZFkb6nQy0WsemQILvk8VqvyH4=\n-----END PUBLIC KEY-----\n",
    "cifra_x25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEAKz/FWqhpLdy5txCvSeduMLsbiZBll5/TBpV5dlzBZmI=\n-----END PUBLIC KEY-----\n",
    "impressao": "e654df9944ad1abd183fff1ce12544ee",
    "criada_em": "2026-12-13T00:00:00Z",
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "custodia/agentes/desenvolvedor-2.json"
   }
  ],
  "alcance": [],
  "alcance_negado": [],
  "ordens": {
   "tipos": [
    "executar",
    "revisar",
    "auditar",
    "informar",
    "parar"
   ]
  },
  "limites": {
   "teto_24h": 12,
   "max_janela": 12,
   "custo_brl_acionamento": 0,
   "orcamento_brl_24h": 0,
   "bloqueado": true,
   "motivo": "D2/Maestro bloqueado até decisão do Renato"
  },
  "historico": [
   {
    "seq": 1,
    "em": "2026-12-13T00:00:00Z",
    "acao": "cadastro",
    "por": "D2 (ia-vigia, chaves no cofre do ia-propria-hml)",
    "ref": "custodia/agentes/desenvolvedor-2.json",
    "detalhe": "só chaves públicas"
   },
   {
    "seq": 2,
    "em": "2026-12-20T13:50:00Z",
    "acao": "importacao",
    "por": "D7 (importação, DEV102 etapa 2)",
    "ref": "registro-agentes/LEIA-ME.md, seção Fontes",
    "detalhe": "bloqueio copiado de central_politica (G1EB1T); sem prova de alcance"
   },
   {
    "seq": 3,
    "em": "2026-12-20T14:04:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "registro-agentes/LEIA-ME.md e REVISAO-ALCANCE.md",
    "detalhe": "REGISTRO-AGENTES/1 → /2: canal vira canais[] (configurado × habilitado observado; janela fica na Central)"
   },
   {
    "seq": 4,
    "em": "2026-12-20T14:31:00Z",
    "acao": "canal",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-2: webhook-iap observado ligado no HML (agente ia-propria), registrado como irregularidade; divergência de emissor (ia-propria × d2-hml) registrada para decisão"
   },
   {
    "seq": 5,
    "em": "2026-12-20T14:31:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-3: datas regravadas uma vez (CORRECOES-HISTORICO.json); C-7: observado_hml"
   }
  ],
  "canais": [
   {
    "id": "webhook-iap",
    "modo": "webhook",
    "papel": "unico",
    "configurado": false,
    "habilitado": {
     "valor": true,
     "fonte": "pts_hml.agentes.ia-propria: modo webhook, ativo=true, com endpoint (ia-orquestrador), batimento 14:25Z; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
     "conferido_em": "2026-12-20T14:27:12Z"
    },
    "interruptor": "pts_hml.agentes (ativo e endpoint do ia-orquestrador)",
    "repositorio": null,
    "ref": "protocolo/CONTRATO-ACIONAMENTO-IAP.md",
    "chave": "custodia/agentes/desenvolvedor-2.json",
    "identidade": "d2-hml",
    "irregularidade": "o webhook da IAP está ligado na Central (agente ia-propria) sem identidade declarada no registro; não aciona: D2 suspenso e bloqueado na JANELA/2"
   }
  ],
  "presenca_hml": {
   "emissor": {
    "valor": "presente",
    "fonte": "pts_hml.emissores contém d2-hml; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "agente": {
    "valor": "presente",
    "fonte": "pts_hml.agentes contém desenvolvedor-2; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "politica": {
    "valor": "presente",
    "fonte": "central_politica contém desenvolvedor-2; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   }
  },
  "observado_hml": {
   "lido_em": "2026-12-20T17:08:51Z",
   "leitura": "evidencias/hml-20261220T1708Z.json",
   "politica": {
    "motivo": "D2/Maestro bloqueado até decisão do Renato",
    "teto_24h": 12,
    "bloqueado": true,
    "max_janela": 12,
    "orcamento_brl_24h": 0,
    "custo_brl_acionamento": 0
   },
   "prazo": null,
   "agente": {
    "emissor": "ia-propria",
    "modo": "manual",
    "ativo": true,
    "tem_endpoint": false
   },
   "emissor": {
    "id": "d2-hml",
    "ativo": false
   }
  },
  "divergencias": [
   {
    "campo": "emissor",
    "ref": "HML: pts_hml.agentes.desenvolvedor-2 usa o emissor ia-propria (ativo); o registro segue a OD 016 (d2-hml, que existe no HML com ativo=false). Parecer D3 66a4c42 §6 item 3",
    "desde": "2026-12-20T14:27:12Z",
    "decisao": "pendente: o Renato decide o emissor do D2 (ia-propria ou d2-hml)"
   }
  ]
 },
 {
  "versao": "REGISTRO-AGENTES/2",
  "id": "desenvolvedor-3",
  "apelido": "D3",
  "papel": "auditor",
  "situacao": "ativo",
  "emissor_pts": "d3-hml",
  "identidades": [
   {
    "nome": "d3-hml",
    "estado": "substituida",
    "assinatura_ed25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEALAt3ULc0pJJre4OgqW6p3lnqwHGckEVfXyGRJ2heTNg=\n-----END PUBLIC KEY-----\n",
    "cifra_x25519": null,
    "impressao": "3363922b3578e1b577d73cb765030027",
    "criada_em": "2026-12-19T00:02:13.969Z",
    "valida_ate": null,
    "encerrada_em": "2026-12-19T03:56:13Z",
    "motivo": "canal/v2 (nota 270) trocou só a chave pública do D3",
    "fonte": "rf-sistemas/maestro-canal@canal/v1:chaves/d3-hml.json"
   },
   {
    "nome": "d3-hml",
    "estado": "ativa",
    "assinatura_ed25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEANRzdjm+Y8kBQVUAePFAI5D+d4H8SWa6A3/K2x3ZcKrg=\n-----END PUBLIC KEY-----\n",
    "cifra_x25519": null,
    "impressao": "e9d05ce82d295b779ef547e06f0fb6aa",
    "criada_em": "2026-12-19T03:56:13.333Z",
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "rf-sistemas/maestro-canal@canal/v2:chaves/d3-hml.json"
   },
   {
    "nome": "d3c1",
    "estado": "ativa",
    "assinatura_ed25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEATFTEHznO9y4VI439CLivvHQeVJe2wudKNpBO4rzbJGU=\n-----END PUBLIC KEY-----\n",
    "cifra_x25519": null,
    "impressao": "d72afff163a9f0d8c4ad9675e77be3e15f67dc77ab84319e85906df2d2087fc6",
    "criada_em": "2026-12-19T22:58:33Z",
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "pts_hml.d3_documentos seq 1 (D3-CHAVE/1 registrar, hash ff703661…, documento_sha256 9aea53ae…, assinado pela passkey; aplicado 2026-12-19T23:37:41Z = T1). Uso comprovado: T2-7 ORD-20261220-Y2YZ1Q3U, 5/5 assinaturas (notas 357 a 360; parecer D3 solutions-tests d4e3e68)",
    "chave_id": "d3c1",
    "formato_impressao": "spki-sha256-64",
    "autoridade": "d3-chave-1",
    "no_hml": {
     "valor": "presente",
     "fonte": "pts_hml.d3_documentos seq 1, chave_id d3c1, impressao_sha256 d72afff1…7fc6; d3_registros n=1..5 com d3c1; leitura SELECT no HML (conector Supabase, sessão D7, só leitura) em 2026-12-20T14:15Z; evidencias/hml-20261220T1415Z.json",
     "conferido_em": "2026-12-20T14:15:00Z"
    }
   }
  ],
  "alcance": [
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [
     "claude/d3-rotina-*"
    ],
    "canal_ramos": [],
    "prova": {
     "ref": "prova RA-13 (notas 358 e 359 da DEV102: rotina v3 leu e gravou em solutions-tests)",
     "em": "2026-12-20T13:07:57Z"
    }
   },
   {
    "repositorio": "rf-sistemas/maestro-canal",
    "uso": "canal",
    "canal_id": "mcanal-v2",
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [
     "claude/d3-rotina-*"
    ],
    "prova": {
     "ref": "ramo claude/d3-rotina-202612191518 do maestro-canal (d8eb61e), gravado pela rotina",
     "em": "2026-12-19T15:19:57Z"
    }
   }
  ],
  "alcance_negado": [],
  "ordens": {
   "tipos": [
    "auditar",
    "informar",
    "parar"
   ]
  },
  "limites": {
   "teto_24h": 6,
   "max_janela": 6,
   "custo_brl_acionamento": 0,
   "orcamento_brl_24h": 0,
   "bloqueado": true,
   "motivo": "canal antigo do D3 bloqueado: D3 só pelo canal segregado, depois da autorização",
   "prazo_sessao_min": 45,
   "sem_recebida_min": 25
  },
  "historico": [
   {
    "seq": 1,
    "em": "2026-12-12T00:00:00Z",
    "acao": "cadastro",
    "por": "Renato",
    "ref": "OD 003 (solutions-tests/README.md)",
    "detalhe": "auditoria independente"
   },
   {
    "seq": 2,
    "em": "2026-12-19T00:02:13Z",
    "acao": "canal",
    "por": "Renato",
    "ref": "maestro-canal tag canal/v1 (I-6)",
    "detalhe": "chave pública do canal MCANAL/1"
   },
   {
    "seq": 3,
    "em": "2026-12-19T03:56:13Z",
    "acao": "rotacao_chave",
    "por": "Renato",
    "ref": "maestro-canal tag canal/v2 (nota 270)",
    "detalhe": "troca só a chave pública do D3"
   },
   {
    "seq": 4,
    "em": "2026-12-20T13:50:00Z",
    "acao": "importacao",
    "por": "D7 (importação, DEV102 etapa 2)",
    "ref": "registro-agentes/LEIA-ME.md, seção Fontes",
    "detalhe": "limites de central_politica (G1EB1T) e prazo de central/prazo-por-agente.sql"
   },
   {
    "seq": 5,
    "em": "2026-12-20T14:04:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "registro-agentes/LEIA-ME.md e REVISAO-ALCANCE.md",
    "detalhe": "REGISTRO-AGENTES/1 → /2: canal vira canais[] (configurado × habilitado observado; janela fica na Central)"
   },
   {
    "seq": 6,
    "em": "2026-12-20T14:04:00Z",
    "acao": "canal",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "registro-agentes/LEIA-ME.md e REVISAO-ALCANCE.md",
    "detalhe": "canal direto Ed25519 (d3c1) cadastrado como alvo, não configurado; identidade d3c1 pendente, espelho da cadeia D3-CHAVE/1"
   },
   {
    "seq": 7,
    "em": "2026-12-20T14:04:00Z",
    "acao": "alcance",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "registro-agentes/LEIA-ME.md e REVISAO-ALCANCE.md",
    "detalhe": "revisão R-1: maestro-canal é só canal (mcanal-v2) e sai do ALCANCE de trabalho; sai do registro quando o canal/v2 for desativado (T4)"
   },
   {
    "seq": 8,
    "em": "2026-12-20T14:21:00Z",
    "acao": "canal",
    "por": "D7 (DEV102 etapa 2, entrega 3)",
    "ref": "notas 357 a 360 da DEV102; parecer D3 T2-7 (solutions-tests d4e3e68); CORRECAO-T1.md",
    "detalhe": "CORREÇÃO: a entrega 2 dizia que a T1 não tinha ocorrido. A T1 ocorreu (documento aplicado 2026-12-19T23:37:41Z) e a d3c1 foi usada na T2-7. d3c1 passa a ativa com no_hml presente; canal direto configurado, habilitado observado e principal; mcanal-v2 segue como volta"
   },
   {
    "seq": 9,
    "em": "2026-12-20T14:31:00Z",
    "acao": "canal",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "T1 aplicado 2026-12-19T23:37:41Z (aceite D3 4932a0d, citado em 66a4c42); T2-6 nota 357; T2-7 notas 358 a 360 e aceite D3 d4e3e68; parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-1/C-4: autorização verificável do espelho da d3c1 e do canal direto (feito em f17a2cc): leitura do HML guardada, com sha256; a autoridade é a cadeia D3-CHAVE/1 da passkey e o d3_direto",
    "autorizacao": {
     "tipo": "espelho_hml",
     "leitura": "evidencias/hml-20261220T1427Z.json",
     "sha256": "384c709f25e81b768e5be17a8d1e40127414a967aa141ef9fca00a982aa3f1a1"
    }
   },
   {
    "seq": 10,
    "em": "2026-12-20T14:31:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-3: datas regravadas uma vez; C-5: irregularidade claude/project-thread-*; C-7: observado_hml e divergência D-1 explícita"
   },
   {
    "seq": 11,
    "em": "2026-12-20T17:09:00Z",
    "acao": "formato",
    "por": "D7 (DEV102, entrega 5)",
    "ref": "parecer D5 8d95dc0 P-5; nota 385 (14:38:10Z, restauração autorizada pelo Renato) e nota 389 (14:57:46Z, 'Não renovar nem desbloquear'); evidencias/hml-20261220T1708Z.json",
    "detalhe": "D-1 encerrada: o HML voltou a max_janela 6, bloqueado true, teto_24h 6, custos 0 (igual ao declarado); observado_hml atualizado pela leitura de 17:08:51Z; nada foi alterado no HML"
   }
  ],
  "canais": [
   {
    "id": "mcanal-v2",
    "modo": "mcanal",
    "papel": "volta",
    "configurado": true,
    "habilitado": {
     "valor": "desconhecido",
     "fonte": "CANAL_ATIVO fica no maestro-executor, fora do alcance de qualquer agente; o lado da Central (pts_hml.agentes.desenvolvedor-3, modo github_dispatch) está ativo=false na leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json); o canal/v2 está congelado como volta",
     "conferido_em": null
    },
    "interruptor": "variável CANAL_ATIVO do maestro-executor",
    "repositorio": "rf-sistemas/maestro-canal",
    "ref": "canal/v2",
    "chave": "chaves/d3-hml.json",
    "identidade": "d3-hml"
   },
   {
    "id": "direto-d3c1",
    "modo": "direto_ed25519",
    "papel": "principal",
    "configurado": true,
    "habilitado": {
     "valor": true,
     "fonte": "pts_hml.config d3_direto = {ativo:true, so_ed25519:false} (T2-6, nota 357); leitura SELECT no HML (conector Supabase, sessão D7, só leitura) em 2026-12-20T14:15Z; evidencias/hml-20261220T1415Z.json",
     "conferido_em": "2026-12-20T14:15:00Z"
    },
    "interruptor": "pts_hml.config d3_direto.ativo (hoje true); a virada sem HMAC é d3_direto.so_ed25519 (T3, ainda false)",
    "repositorio": null,
    "ref": "solutions-tests claude/d1-canal-direto (DESENHO.md); rotina-d3/v3 (ROTINA_REF 1e8b761); aceite T2-7 em d4e3e68",
    "chave": "pts_hml.d3_chaves, chave_id d3c1 (autoridade: cadeia D3-CHAVE/1)",
    "identidade": "d3c1"
   }
  ],
  "presenca_hml": {
   "emissor": {
    "valor": "presente",
    "fonte": "pts_hml.emissores contém d3-hml; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "agente": {
    "valor": "presente",
    "fonte": "pts_hml.agentes contém desenvolvedor-3; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "politica": {
    "valor": "presente",
    "fonte": "central_politica contém desenvolvedor-3; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   }
  },
  "observado_hml": {
   "lido_em": "2026-12-20T17:08:51Z",
   "leitura": "evidencias/hml-20261220T1708Z.json",
   "politica": {
    "motivo": "canal antigo do D3 bloqueado: D3 só pelo canal segregado, depois da autorização",
    "teto_24h": 6,
    "bloqueado": true,
    "max_janela": 6,
    "orcamento_brl_24h": 0,
    "custo_brl_acionamento": 0
   },
   "prazo": {
    "prazo_sessao_min": 45,
    "sem_recebida_min": 25
   },
   "agente": {
    "emissor": "d3-hml",
    "modo": "github_dispatch",
    "ativo": false,
    "tem_endpoint": true
   },
   "emissor": {
    "id": "d3-hml",
    "ativo": true
   }
  },
  "alcance_irregular": [
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "ramos": [
     "claude/project-thread-*"
    ],
    "prova": {
     "ref": "pareceres do D3 gravados em claude/project-thread-* (66a4c42 em claude/project-thread-ma7f7m; 63dff03 em claude/project-thread-f87qup)",
     "em": "2026-12-20T14:18:33Z"
    },
    "tratamento": "sessões do D3 passam a gravar em claude/d3-* (exclusivo); claude/project-thread-* é de qualquer sessão da conta"
   }
  ]
 },
 {
  "versao": "REGISTRO-AGENTES/2",
  "id": "desenvolvedor-4",
  "apelido": "D4",
  "papel": "executor",
  "situacao": "proposto",
  "emissor_pts": null,
  "presenca_hml": {
   "emissor": {
    "valor": "ausente",
    "fonte": "pts_hml.emissores não contém emissor do D4; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   },
   "agente": {
    "valor": "ausente",
    "fonte": "pts_hml.agentes não contém desenvolvedor-4; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   },
   "politica": {
    "valor": "ausente",
    "fonte": "central_politica não contém desenvolvedor-4; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   }
  },
  "observado_hml": {
   "lido_em": "2026-12-20T17:08:51Z",
   "leitura": "evidencias/hml-20261220T1708Z.json",
   "politica": null,
   "prazo": null,
   "agente": null,
   "emissor": null
  },
  "identidades": [
   {
    "nome": "d4-executor",
    "estado": "pendente",
    "assinatura_ed25519": null,
    "cifra_x25519": null,
    "impressao": null,
    "criada_em": null,
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "pendente: modelo; nenhuma chave nem App é criado pelo modelo"
   }
  ],
  "alcance": [
   {
    "repositorio": "rf-sistemas/solutions-estudio",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [
     "claude/d4-*"
    ],
    "canal_ramos": [],
    "prova": {
     "ref": "commits de autor 'D4' em claude/d4-autonomia-maestro e claude/d4-joana-estudio-maestro (solutions-estudio) e 'D4 (Claude)' em claude/d4-integracao-maestro (ia-propria-solutions); notas 389 e 390 do HML",
     "em": "2026-12-20T17:12:00Z"
    }
   },
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "modelo isolamento-desenvolvedores/modelos (proposta, sem uso)",
     "em": "2026-12-20T17:12:00Z"
    }
   },
   {
    "repositorio": "rf-sistemas/ia-propria-solutions",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [
     "claude/d4-*"
    ],
    "canal_ramos": [],
    "prova": {
     "ref": "commits de autor 'D4' em claude/d4-autonomia-maestro e claude/d4-joana-estudio-maestro (solutions-estudio) e 'D4 (Claude)' em claude/d4-integracao-maestro (ia-propria-solutions); notas 389 e 390 do HML",
     "em": "2026-12-20T17:12:00Z"
    }
   }
  ],
  "alcance_negado": [],
  "canais": [],
  "ordens": {
   "tipos": [],
   "previstos": []
  },
  "limites": {
   "teto_24h": 1,
   "max_janela": 1,
   "custo_brl_acionamento": 0,
   "orcamento_brl_24h": 0,
   "bloqueado": true,
   "motivo": "proposto na entrega 5 (P-4): sem identidade própria, sem canal e sem decisão do Renato"
  },
  "historico": [
   {
    "seq": 1,
    "em": "2026-12-20T17:12:00Z",
    "acao": "cadastro",
    "por": "modelo novo-desenvolvedor",
    "ref": "DEV102 entrega 5, P-4 do parecer D5 8d95dc0 (equipe D1 a D8); gerado pelo modelo isolamento-desenvolvedores/modelos/novo-desenvolvedor.mjs",
    "detalhe": "proposto e bloqueado; papel executor; sem identidade própria (age como RFLOGISTICA, como todas as sessões); nada foi criado no GitHub nem no HML"
   }
  ]
 },
 {
  "versao": "REGISTRO-AGENTES/2",
  "id": "desenvolvedor-5",
  "apelido": "D5",
  "papel": "revisor",
  "situacao": "proposto",
  "emissor_pts": null,
  "identidades": [
   {
    "nome": "d5-revisor",
    "estado": "pendente",
    "assinatura_ed25519": null,
    "cifra_x25519": null,
    "impressao": null,
    "criada_em": null,
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "pendente: nenhuma chave do D5 existe nem é criada (DEV102: sem credenciais); o nome não presume rotina (parecer D3 66a4c42 §5)"
   }
  ],
  "alcance": [
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [
     "claude/d5-*"
    ],
    "canal_ramos": [],
    "prova": {
     "ref": "ramo claude/d5-validacao-m1 (204d412, autor D5): validação independente do M-1 do D3, só acrescenta validacao/d5-m1-9e954f7/",
     "em": "2026-12-20T14:01:32Z"
    }
   },
   {
    "repositorio": "rf-sistemas/solutions-estudio",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "parecer D5 204d412 lê a base do D1 solutions-estudio 8eb7f9b (só leitura)",
     "em": "2026-12-20T14:01:32Z"
    }
   }
  ],
  "alcance_negado": [],
  "canais": [],
  "ordens": {
   "tipos": [],
   "previstos": [
    "revisar",
    "informar",
    "parar"
   ]
  },
  "limites": {
   "teto_24h": 1,
   "max_janela": 1,
   "custo_brl_acionamento": 0,
   "orcamento_brl_24h": 0,
   "bloqueado": true,
   "motivo": "proposto e inativo (DEV102 etapa 2, entrega 2): sem chave, sem rotina, sem canal e sem decisão do Renato"
  },
  "historico": [
   {
    "seq": 1,
    "em": "2026-12-20T14:04:00Z",
    "acao": "cadastro",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "DEV102 etapa 2, entrega 2, item 1 (coordenação Joana)",
    "detalhe": "proposto e inativo; papel, emissor e alcance a definir"
   },
   {
    "seq": 2,
    "em": "2026-12-20T14:21:00Z",
    "acao": "papel",
    "por": "D7 (DEV102 etapa 2, entrega 3)",
    "ref": "DEV102 etapa 2, entrega 3, item 3 (coordenação Joana)",
    "detalhe": "papel a_definir → revisor (validação independente); continua proposto e bloqueado; nenhuma credencial criada"
   },
   {
    "seq": 3,
    "em": "2026-12-20T14:21:00Z",
    "acao": "alcance",
    "por": "D7 (DEV102 etapa 2, entrega 3)",
    "ref": "solutions-tests claude/d5-validacao-m1 204d412",
    "detalhe": "alcance observado: escrita só em claude/d5-* do solutions-tests; solutions-estudio só leitura. Descreve, não concede"
   },
   {
    "seq": 4,
    "em": "2026-12-20T14:21:00Z",
    "acao": "ordens",
    "por": "D7 (DEV102 etapa 2, entrega 3)",
    "ref": "DEV102 etapa 2, entrega 3, item 3",
    "detalhe": "ordens.previstos = revisar, informar, parar (só depois da ativação); tipos continua vazio"
   },
   {
    "seq": 5,
    "em": "2026-12-20T14:31:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-3: datas regravadas uma vez; identidade d5-rotina → d5-revisor (pendente, sem chave); C-7: observado_hml (tudo ausente no HML)"
   }
  ],
  "presenca_hml": {
   "emissor": {
    "valor": "ausente",
    "fonte": "pts_hml.emissores não contém emissor do D5; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "agente": {
    "valor": "ausente",
    "fonte": "pts_hml.agentes não contém desenvolvedor-5; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "politica": {
    "valor": "ausente",
    "fonte": "central_politica não contém desenvolvedor-5; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   }
  },
  "observado_hml": {
   "lido_em": "2026-12-20T17:08:51Z",
   "leitura": "evidencias/hml-20261220T1708Z.json",
   "politica": null,
   "prazo": null,
   "agente": null,
   "emissor": null
  }
 },
 {
  "versao": "REGISTRO-AGENTES/2",
  "id": "desenvolvedor-6",
  "apelido": "D6",
  "papel": "executor",
  "situacao": "proposto",
  "emissor_pts": null,
  "presenca_hml": {
   "emissor": {
    "valor": "ausente",
    "fonte": "pts_hml.emissores não contém emissor do D6; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   },
   "agente": {
    "valor": "ausente",
    "fonte": "pts_hml.agentes não contém desenvolvedor-6; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   },
   "politica": {
    "valor": "ausente",
    "fonte": "central_politica não contém desenvolvedor-6; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   }
  },
  "observado_hml": {
   "lido_em": "2026-12-20T17:08:51Z",
   "leitura": "evidencias/hml-20261220T1708Z.json",
   "politica": null,
   "prazo": null,
   "agente": null,
   "emissor": null
  },
  "identidades": [
   {
    "nome": "d6-executor",
    "estado": "pendente",
    "assinatura_ed25519": null,
    "cifra_x25519": null,
    "impressao": null,
    "criada_em": null,
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "pendente: modelo; nenhuma chave nem App é criado pelo modelo"
   }
  ],
  "alcance": [
   {
    "repositorio": "rf-sistemas/solutions-estudio",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [
     "claude/d6-*"
    ],
    "canal_ramos": [],
    "prova": {
     "ref": "commits de autor 'Claude (D6)' em claude/d6-aprovacao-visual (solutions-estudio); Renato, 20/12/2026: 'O D6 existe e atua na aprovação visual do Solutions'",
     "em": "2026-12-20T17:12:00Z"
    }
   },
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "modelo isolamento-desenvolvedores/modelos (proposta, sem uso)",
     "em": "2026-12-20T17:12:00Z"
    }
   },
   {
    "repositorio": "rf-sistemas/ia-propria-solutions",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "modelo isolamento-desenvolvedores/modelos (proposta, sem uso)",
     "em": "2026-12-20T17:12:00Z"
    }
   }
  ],
  "alcance_negado": [],
  "canais": [],
  "ordens": {
   "tipos": [],
   "previstos": []
  },
  "limites": {
   "teto_24h": 1,
   "max_janela": 1,
   "custo_brl_acionamento": 0,
   "orcamento_brl_24h": 0,
   "bloqueado": true,
   "motivo": "proposto na entrega 5 (P-4): sem identidade própria, sem canal e sem decisão do Renato"
  },
  "historico": [
   {
    "seq": 1,
    "em": "2026-12-20T17:12:00Z",
    "acao": "cadastro",
    "por": "modelo novo-desenvolvedor",
    "ref": "DEV102 entrega 5, P-4 do parecer D5 8d95dc0 (equipe D1 a D8); gerado pelo modelo isolamento-desenvolvedores/modelos/novo-desenvolvedor.mjs",
    "detalhe": "proposto e bloqueado; papel executor; sem identidade própria (age como RFLOGISTICA, como todas as sessões); nada foi criado no GitHub nem no HML"
   }
  ]
 },
 {
  "versao": "REGISTRO-AGENTES/2",
  "id": "desenvolvedor-7",
  "apelido": "D7",
  "papel": "infraestrutura",
  "situacao": "proposto",
  "emissor_pts": "d7-hml",
  "identidades": [
   {
    "nome": "d7-rotina",
    "estado": "pendente",
    "assinatura_ed25519": null,
    "cifra_x25519": null,
    "impressao": null,
    "criada_em": null,
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "pendente: par a gerar no aparelho do Renato (credencial.html), por decisão dele"
   }
  ],
  "alcance": [
   {
    "repositorio": "rf-sistemas/solutions-estudio",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [
     "claude/d7-*"
    ],
    "canal_ramos": [],
    "prova": {
     "ref": "push do ramo claude/d7-registro-agentes (b21cf3c) pela sessão do D7",
     "em": "2026-12-20T13:53:42Z"
    }
   },
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "leitura pelo D7 (clone): DESENHO do canal direto b140e89 e pareceres do D3 citados nas entregas",
     "em": "2026-12-20T13:53:42Z"
    }
   },
   {
    "repositorio": "rf-sistemas/maestro-canal",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "leitura pelo D7 (clone): chaves do canal/v1 e canal/v2 comparadas na entrega 2 (evidencias/comparar.json)",
     "em": "2026-12-20T14:04:33Z"
    }
   },
   {
    "repositorio": "rf-sistemas/ia-propria-solutions",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "leitura pelo D7 (clone) no diagnóstico da entrega 1",
     "em": "2026-12-20T13:53:42Z"
    }
   }
  ],
  "alcance_negado": [],
  "ordens": {
   "tipos": [
    "informar",
    "parar"
   ]
  },
  "limites": {
   "teto_24h": 2,
   "max_janela": 2,
   "custo_brl_acionamento": 0,
   "orcamento_brl_24h": 0,
   "bloqueado": true,
   "motivo": "proposto: sem chaves, sem rotina e sem decisão do Renato (DEV102)"
  },
  "historico": [
   {
    "seq": 1,
    "em": "2026-12-20T13:50:00Z",
    "acao": "cadastro",
    "por": "D7 (importação, DEV102 etapa 2)",
    "ref": "DEV102 etapa 2, autorizada pela Joana em 20/12/2026",
    "detalhe": "cadastro proposto; nada ativado"
   },
   {
    "seq": 2,
    "em": "2026-12-20T14:04:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "registro-agentes/LEIA-ME.md e REVISAO-ALCANCE.md",
    "detalhe": "REGISTRO-AGENTES/1 → /2: canal vira canais[] (configurado × habilitado observado; janela fica na Central)"
   },
   {
    "seq": 3,
    "em": "2026-12-20T14:04:00Z",
    "acao": "alcance",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "registro-agentes/LEIA-ME.md e REVISAO-ALCANCE.md",
    "detalhe": "prova de escrita no próprio ramo registrada; sem mudança de permissão"
   },
   {
    "seq": 4,
    "em": "2026-12-20T14:31:00Z",
    "acao": "alcance",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-5: alcance real do D7 declarado: leitura de solutions-tests, maestro-canal e ia-propria-solutions (privados); escrita só claude/d7-* no solutions-estudio"
   },
   {
    "seq": 5,
    "em": "2026-12-20T14:31:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-3: datas regravadas uma vez; C-7: observado_hml"
   }
  ],
  "canais": [],
  "presenca_hml": {
   "emissor": {
    "valor": "ausente",
    "fonte": "pts_hml.emissores não contém d7-hml; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "agente": {
    "valor": "ausente",
    "fonte": "pts_hml.agentes não contém desenvolvedor-7; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "politica": {
    "valor": "ausente",
    "fonte": "central_politica não contém desenvolvedor-7; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   }
  },
  "observado_hml": {
   "lido_em": "2026-12-20T17:08:51Z",
   "leitura": "evidencias/hml-20261220T1708Z.json",
   "politica": null,
   "prazo": null,
   "agente": null,
   "emissor": null
  }
 },
 {
  "versao": "REGISTRO-AGENTES/2",
  "id": "desenvolvedor-8",
  "apelido": "D8",
  "papel": "executor",
  "situacao": "proposto",
  "emissor_pts": null,
  "presenca_hml": {
   "emissor": {
    "valor": "ausente",
    "fonte": "pts_hml.emissores não contém emissor do D8; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   },
   "agente": {
    "valor": "ausente",
    "fonte": "pts_hml.agentes não contém desenvolvedor-8; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   },
   "politica": {
    "valor": "ausente",
    "fonte": "central_politica não contém desenvolvedor-8; leitura SELECT do HML em 2026-12-20T17:08:51Z (evidencias/hml-20261220T1708Z.json)",
    "conferido_em": "2026-12-20T17:08:51Z"
   }
  },
  "observado_hml": {
   "lido_em": "2026-12-20T17:08:51Z",
   "leitura": "evidencias/hml-20261220T1708Z.json",
   "politica": null,
   "prazo": null,
   "agente": null,
   "emissor": null
  },
  "identidades": [
   {
    "nome": "d8-executor",
    "estado": "pendente",
    "assinatura_ed25519": null,
    "cifra_x25519": null,
    "impressao": null,
    "criada_em": null,
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "pendente: modelo; nenhuma chave nem App é criado pelo modelo"
   }
  ],
  "alcance": [
   {
    "repositorio": "rf-sistemas/solutions-estudio",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [
     "claude/d8-*"
    ],
    "canal_ramos": [],
    "prova": {
     "ref": "commit de autor 'D8' em claude/d8-estudio-integral (solutions-estudio, Demanda 20 @0ccaff0); nota 388 do HML",
     "em": "2026-12-20T17:12:00Z"
    }
   },
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "modelo isolamento-desenvolvedores/modelos (proposta, sem uso)",
     "em": "2026-12-20T17:12:00Z"
    }
   },
   {
    "repositorio": "rf-sistemas/ia-propria-solutions",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [],
    "canal_ramos": [],
    "prova": {
     "ref": "modelo isolamento-desenvolvedores/modelos (proposta, sem uso)",
     "em": "2026-12-20T17:12:00Z"
    }
   }
  ],
  "alcance_negado": [],
  "canais": [],
  "ordens": {
   "tipos": [],
   "previstos": []
  },
  "limites": {
   "teto_24h": 1,
   "max_janela": 1,
   "custo_brl_acionamento": 0,
   "orcamento_brl_24h": 0,
   "bloqueado": true,
   "motivo": "proposto na entrega 5 (P-4): sem identidade própria, sem canal e sem decisão do Renato"
  },
  "historico": [
   {
    "seq": 1,
    "em": "2026-12-20T17:12:00Z",
    "acao": "cadastro",
    "por": "modelo novo-desenvolvedor",
    "ref": "DEV102 entrega 5, P-4 do parecer D5 8d95dc0 (equipe D1 a D8); gerado pelo modelo isolamento-desenvolvedores/modelos/novo-desenvolvedor.mjs",
    "detalhe": "proposto e bloqueado; papel executor; sem identidade própria (age como RFLOGISTICA, como todas as sessões); nada foi criado no GitHub nem no HML"
   }
  ],
  "alcance_irregular": [
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "ramos": [
     "claude/d8-*"
    ],
    "prova": {
     "ref": "claude/d8-laboratorio-maestro no solutions-tests (commit de 2026-12-20T15:38:03Z, autor 'Claude')",
     "em": "2026-12-20T17:12:00Z"
    },
    "tratamento": "executor não grava no repositório do auditor (C-5): o laboratório do D8 passa para claude/d8-* no solutions-estudio ou para repositório do projeto (Demanda 20); até lá, a M1 lista como irregular"
   }
  ]
 },
 {
  "versao": "REGISTRO-AGENTES/2",
  "id": "dev1-claude",
  "apelido": "D1",
  "papel": "executor",
  "situacao": "ativo",
  "emissor_pts": "dev1-claude",
  "identidades": [
   {
    "nome": "dev1-rotina",
    "estado": "revogada",
    "assinatura_ed25519": null,
    "cifra_x25519": null,
    "impressao": "79d82bfd45c4583ab5572e7bd08cbf1b",
    "criada_em": null,
    "valida_ate": null,
    "encerrada_em": "2026-12-14T03:13:00Z",
    "motivo": "par substituído por um novo gerado no aparelho do Renato",
    "fonte": "ponte/v2/chaves/dev1-rotina.json (campo substitui)"
   },
   {
    "nome": "dev1-rotina",
    "estado": "ativa",
    "assinatura_ed25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA2iW/eQRfHJGtKiWQO9FQDx3fCgGDGhEYZkPzfRiC/Bs=\n-----END PUBLIC KEY-----\n",
    "cifra_x25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEACMNDBm35DIRLP8trUhYWZ/lCbrC9D5QAkiqIAloidEA=\n-----END PUBLIC KEY-----\n",
    "impressao": "961b063be2be6605f813365eef2e9f2e",
    "criada_em": "2026-12-14T12:31:34.653Z",
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "ponte/v2/chaves/dev1-rotina.json"
   },
   {
    "nome": "dev1-claude",
    "estado": "nao_declarada",
    "assinatura_ed25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAVnEu4oZoVW3VDz7uz0E6FSlRRV1KH4rokuOzNjnhKUg=\n-----END PUBLIC KEY-----\n",
    "cifra_x25519": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEAJiXtY+D4HNVMqHFgiOnuko6lhzHKXPVouY6W1fOSiG8=\n-----END PUBLIC KEY-----\n",
    "impressao": "ca3454390b179608dbd34676f29cd182",
    "criada_em": "2026-12-13T17:29:08.476Z",
    "valida_ate": null,
    "encerrada_em": null,
    "motivo": null,
    "fonte": "ponte/v2/chaves/dev1-claude.json (arquivo sem campo ativa)"
   }
  ],
  "alcance": [
   {
    "repositorio": "rf-sistemas/solutions-estudio",
    "uso": "trabalho",
    "canal_id": "ponte-v2",
    "leitura": true,
    "escrita_ramos": [
     "entrega/ord-*"
    ],
    "canal_ramos": [
     "ponte-agentes"
    ],
    "prova": {
     "ref": "docs/acionamento/dev1-rotina.md (repositório: só solutions-estudio) e ramos entrega/ord-* publicados pela rotina",
     "em": "2026-12-14T13:05:00Z"
    },
    "identidades": [
     "dev1-rotina"
    ]
   },
   {
    "repositorio": "rf-sistemas/solutions-estudio",
    "uso": "trabalho",
    "canal_id": null,
    "leitura": true,
    "escrita_ramos": [
     "claude/d1-*"
    ],
    "canal_ramos": [],
    "prova": {
     "ref": "ramos claude/d1-* das sessões interativas do D1 (8eb7f9b; PRs #4 e #5 mesclados pelo Renato)",
     "em": "2026-12-20T13:07:57Z"
    },
    "identidades": [
     "dev1-claude"
    ]
   }
  ],
  "alcance_negado": [
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "prova": {
     "ref": "nota 363 da DEV102 (ORD-20261220-1D55H60E impedida), registrada em roteamento.ts 8eb7f9b",
     "em": "2026-12-20T13:07:57Z"
    },
    "identidades": [
     "dev1-rotina"
    ]
   }
  ],
  "ordens": {
   "tipos": [
    "executar",
    "revisar",
    "auditar",
    "informar",
    "parar"
   ]
  },
  "limites": {
   "teto_24h": 12,
   "max_janela": 12,
   "custo_brl_acionamento": 0,
   "orcamento_brl_24h": 0,
   "bloqueado": false,
   "obs": "rotina do D1 no plano Claude já contratado: sem despesa por acionamento"
  },
  "historico": [
   {
    "seq": 1,
    "em": "2026-12-13T17:29:08Z",
    "acao": "cadastro",
    "por": "Renato",
    "ref": "ponte/v2/chaves/dev1-claude.json",
    "detalhe": "chaves da sessão do D1"
   },
   {
    "seq": 2,
    "em": "2026-12-14T03:13:00Z",
    "acao": "rotacao_chave",
    "por": "Renato",
    "ref": "ponte/v2/chaves/dev1-rotina.json (substitui)",
    "detalhe": "par da rotina 79d82bfd45c4583ab5572e7bd08cbf1b revogado; novo 961b063be2be6605f813365eef2e9f2e"
   },
   {
    "seq": 3,
    "em": "2026-12-14T13:05:00Z",
    "acao": "ativacao",
    "por": "Renato (passkey)",
    "ref": "ORD-20261214-RJ9M64LY",
    "detalhe": "identidade dev1-rotina ativada"
   },
   {
    "seq": 4,
    "em": "2026-12-20T13:50:00Z",
    "acao": "importacao",
    "por": "D7 (importação, DEV102 etapa 2)",
    "ref": "registro-agentes/LEIA-ME.md, seção Fontes",
    "detalhe": "limites copiados de central_politica (G1EB1T); alcance negado da nota 363"
   },
   {
    "seq": 5,
    "em": "2026-12-20T14:04:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "registro-agentes/LEIA-ME.md e REVISAO-ALCANCE.md",
    "detalhe": "REGISTRO-AGENTES/1 → /2: canal vira canais[] (configurado × habilitado observado; janela fica na Central)"
   },
   {
    "seq": 6,
    "em": "2026-12-20T14:04:00Z",
    "acao": "alcance",
    "por": "D7 (DEV102 etapa 2, entrega 2)",
    "ref": "registro-agentes/LEIA-ME.md e REVISAO-ALCANCE.md",
    "detalhe": "uso=trabalho; canal_ramos ligados ao canal ponte-v2; sem mudança de permissão"
   },
   {
    "seq": 7,
    "em": "2026-12-20T14:31:00Z",
    "acao": "alcance",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-5: alcance por identidade (R-2), só RESTRINGE: rotina = entrega/ord-* + ponte; sessão interativa = claude/d1-*; negado do solutions-tests vale para a rotina (nota 363); a escrita da sessão no solutions-tests vira alcance_irregular"
   },
   {
    "seq": 8,
    "em": "2026-12-20T14:31:00Z",
    "acao": "formato",
    "por": "D7 (DEV102 etapa 2, entrega 4)",
    "ref": "parecer D3 66a4c42 (C-1 a C-8); registro-agentes/MATRIZ-C1-C8.md",
    "detalhe": "C-3: datas 14:00Z/14:30Z regravadas uma vez para antes dos commits (CORRECOES-HISTORICO.json); C-7: observado_hml (declarado × observado)"
   }
  ],
  "canais": [
   {
    "id": "ponte-v2",
    "modo": "ponte_v2",
    "papel": "unico",
    "configurado": true,
    "habilitado": {
     "valor": true,
     "fonte": "ramo ponte-agentes com respostas da ponte até 20261220042241 (commit 2026-12-20T04:23:31Z) e dev1-rotina.json com ativa=true",
     "conferido_em": "2026-12-20T14:04:00Z"
    },
    "interruptor": "campo ativa de ponte/v2/chaves/dev1-rotina.json (a ponte recusa identidade inativa)",
    "repositorio": "rf-sistemas/solutions-estudio",
    "ref": "ponte-agentes",
    "chave": "ponte/v2/chaves/dev1-rotina.json",
    "identidade": "dev1-rotina"
   }
  ],
  "presenca_hml": {
   "emissor": {
    "valor": "presente",
    "fonte": "pts_hml.emissores contém dev1-claude; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "agente": {
    "valor": "presente",
    "fonte": "pts_hml.agentes contém dev1-claude; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   },
   "politica": {
    "valor": "presente",
    "fonte": "central_politica contém dev1-claude; leitura SELECT do HML em 2026-12-20T14:27:12Z (evidencias/hml-20261220T1427Z.json)",
    "conferido_em": "2026-12-20T14:27:12Z"
   }
  },
  "alcance_irregular": [
   {
    "repositorio": "rf-sistemas/solutions-tests",
    "identidades": [
     "dev1-claude"
    ],
    "ramos": [
     "claude/d1-*"
    ],
    "prova": {
     "ref": "5 ramos claude/d1-* no solutions-tests vistos pelo D7 (claude/d1-canal-direto b140e89, d1-canal-c, d1-nota223-pipefail, d1-promocao-pipefail, d1-regularizacao-b1b3); o D3 contou 6 (parecer 66a4c42 §3)",
     "em": "2026-12-20T14:27:00Z"
    },
    "tratamento": "executor não grava no repositório do auditor: S-5 do D3 (testemunhos num repositório só do D3) ou G4 (app por agente); até lá, a M1 lista como irregular"
   }
  ],
  "observado_hml": {
   "lido_em": "2026-12-20T17:08:51Z",
   "leitura": "evidencias/hml-20261220T1708Z.json",
   "politica": {
    "obs": "rotina do D1 no plano Claude já contratado: sem despesa por acionamento",
    "teto_24h": 12,
    "bloqueado": false,
    "max_janela": 12,
    "orcamento_brl_24h": 0,
    "custo_brl_acionamento": 0
   },
   "prazo": null,
   "agente": {
    "emissor": "dev1-claude",
    "modo": "manual",
    "ativo": true,
    "tem_endpoint": true
   },
   "emissor": {
    "id": "dev1-claude",
    "ativo": true
   }
  }
 }
];
export const escopo = {
 "versao": "REGISTRO-ESCOPO/1",
 "_leia": "Repositórios do escopo do Estúdio que um agente pode ter no alcance. Qualquer repositório fora desta lista é recusado pelo validador (repositórios de clientes nunca entram). Mudança só por PR revisado pelo Renato.",
 "repositorios": {
  "rf-sistemas/solutions-estudio": {
   "classe": "execucao",
   "papel": "Estúdio, Central, PTS, custódia e ponte v2",
   "ramos_protegidos": [
    "main",
    "od*",
    "ponte-agentes",
    "custodia-proposta"
   ],
   "ramos_canal": [
    "ponte-agentes"
   ]
  },
  "rf-sistemas/solutions-tests": {
   "classe": "auditoria",
   "papel": "auditoria independente do D3",
   "ramos_protegidos": [
    "main",
    "od*"
   ],
   "ramos_canal": []
  },
  "rf-sistemas/maestro-canal": {
   "classe": "canal",
   "papel": "envelopes cifrados do canal MCANAL e recibos",
   "ramos_protegidos": [
    "main",
    "recibos",
    "entrega/*"
   ],
   "ramos_canal": [
    "claude/*-rotina-*"
   ]
  },
  "rf-sistemas/ia-propria-solutions": {
   "classe": "execucao",
   "papel": "IAP do D2",
   "ramos_protegidos": [
    "main",
    "marco/*",
    "od*"
   ],
   "ramos_canal": []
  }
 },
 "fora_do_alcance_de_agentes": {
  "rf-sistemas/maestro-executor": "guarda os segredos do canal; nenhuma sessão de agente pode alcançá-lo (B-4, provas h1 a h8)"
 },
 "prefixos_de_escrita": [
  "claude/",
  "entrega/"
 ],
 "tipos_de_ordem": [
  "executar",
  "revisar",
  "auditar",
  "informar",
  "parar"
 ],
 "limites_duros": {
  "_fonte": "pts_hml._central_politica (supabase/pts_hml_janela2_g1eb1t.sql)",
  "teto_24h": [
   1,
   24
  ],
  "max_janela": [
   1,
   12
  ],
  "prazo_sessao_min": [
   5,
   120
  ],
  "sem_recebida_min": [
   1,
   60
  ]
 },
 "padrao_central": {
  "_fonte": "central_prazo_sessao_min global e vigia_universal_min.sem_recebida (maestro-canal/central/prazo-por-agente.sql)",
  "prazo_sessao_min": 20,
  "sem_recebida_min": 5
 },
 "_classes": "execucao: onde executor e infraestrutura gravam; auditoria: onde auditor e revisor gravam; canal: só canal_ramos. Auditor e revisor não gravam em execucao; executor e infraestrutura não gravam em auditoria (C-5 do parecer D3 66a4c42).",
 "agentes_hml_excluidos": {
  "_leia": "Cadastros de pts_hml.agentes que NÃO são agentes do registro, com o motivo. Todo id do HML precisa estar no registro ou aqui (C-2).",
  "ia-propria": "webhook da IAP (produto do D2); é o canal webhook-iap do desenvolvedor-2, não um desenvolvedor",
  "revisor-auto": "revisor automático da Central (função do PTS, OD 011), sem sessão nem repositório",
  "motor-solutions": "motor do Estúdio (Claude por API), manual e inativo; acionar gera custo",
  "rev-teste": "agente de teste do PTS",
  "exec-teste": "agente de teste do PTS",
  "fantasma-teste": "agente de teste do PTS (fora do ar de propósito)",
  "lento-teste": "agente de teste do PTS (não responde de propósito)"
 },
 "irregularidade_global": {
  "desde": "2026-12-12T00:00:00Z",
  "fato": "todas as sessões (D1, D3, D5, D7 e threads) agem no GitHub como RFLOGISTICA pelo app do Claude e alcançam todos os repositórios selecionados da conta, inclusive de clientes; o alcance declarado aqui é a política, não o limite técnico",
  "tratamento": "ISOLAMENTO-GITHUB.md (G2 segregação por repositório, G1, G3, G4)"
 },
 "equipe": {
  "_leia": "Equipe da DEV102: os oito desenvolvedores D1 a D8 (Renato, 20/12/2026: 'O D6 existe e atua na aprovação visual do Solutions'). Fonte única para o inventário e as divergências do isolamento (P-4 do parecer D5 8d95dc0). Papel e ramo são o DECLARADO; o comprovado sai do inventário.",
  "D1": {
   "agente": "dev1-claude",
   "papel": "executor",
   "funcao": "rotina do Estúdio, Central e ponte v2",
   "ramos": [
    "claude/d1-*",
    "entrega/ord-*"
   ]
  },
  "D2": {
   "agente": "desenvolvedor-2",
   "papel": "executor",
   "funcao": "IAP (ia-propria-solutions); bloqueado até decisão do Renato",
   "ramos": [
    "marco/*"
   ]
  },
  "D3": {
   "agente": "desenvolvedor-3",
   "papel": "auditor",
   "funcao": "auditoria independente (solutions-tests) e canal direto d3c1",
   "ramos": [
    "claude/d3-*"
   ]
  },
  "D4": {
   "agente": "desenvolvedor-4",
   "papel": "executor",
   "funcao": "Joana no Estúdio, autonomia do Maestro e integração com a IAP",
   "ramos": [
    "claude/d4-*"
   ]
  },
  "D5": {
   "agente": "desenvolvedor-5",
   "papel": "revisor",
   "funcao": "revisão independente e auditoria das entregas",
   "ramos": [
    "claude/d5-*"
   ]
  },
  "D6": {
   "agente": "desenvolvedor-6",
   "papel": "executor",
   "funcao": "aprovação visual do Solutions",
   "ramos": [
    "claude/d6-*"
   ]
  },
  "D7": {
   "agente": "desenvolvedor-7",
   "papel": "infraestrutura",
   "funcao": "infraestrutura, automação, registro e isolamento",
   "ramos": [
    "claude/d7-*"
   ]
  },
  "D8": {
   "agente": "desenvolvedor-8",
   "papel": "executor",
   "funcao": "Estúdio integral (Demanda 20) e laboratório do Maestro",
   "ramos": [
    "claude/d8-*"
   ]
  }
 }
};
