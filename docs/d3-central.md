# D3 na central de acionamento — integração com independência (OD 016)

- **A central não aciona o D3.** O canal do D3 é "consulta": nenhum gatilho, nenhum token do D3 na central, nenhum código da central roda no ambiente dele.
- O D3 busca, quando e como decidir, as ordens dirigidas a ele com a **credencial própria** (`d3-hml`): `GET /pts/v1/ordens`.
- **Escopo, não veredito:** uma ordem ao D3 só define **o que** auditar (tipo `auditar` ou `informar`). O parecer é do D3, registrado por ele no PTS (nota ou evidência com repositório e commit). A central e a Joana não alteram o parecer.
- **O D3 pode recusar:** se a ordem pedir algo fora do papel de auditor (por exemplo, `executar`), ele registra `impedimento` com o motivo.
- **Auditoria da própria central:** o D3 lê o painel (fases imutáveis, acionamentos, respostas do gatilho) e o código no ramo od015. Liberar o acionamento autônomo de qualquer agente depende do parecer dele.
- Sugestão para a próxima versão do registro (precisa de migração; aguarda autorização): restringir na delegação os tipos de ordem ao D3 a `auditar`, `informar` e `parar`.
