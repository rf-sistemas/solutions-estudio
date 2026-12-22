// D8 · SOL20-BOTAO-01 · equipe e escopo do LABORATÓRIO (fictícios). Os papéis seguem o Registro de Agentes do D7 (REGISTRO-AGENTES/2) e
// as especialidades seguem a proposta do D1 (cenarios.mjs @040253f). Repositórios: só os do laboratório (laboratorio/*), nunca os reais.
export const RENATO = "renato.couto";
export const EQUIPE = [   // quem existe no Registro do laboratório; os demais devs ficam "fora do registro" (não recebem nada)
  { id: "desenvolvedor-7", apelido: "D7", papel: "executor", tipos: ["executar"] },
  { id: "desenvolvedor-8", apelido: "D8", papel: "executor", tipos: ["executar"] },
  { id: "desenvolvedor-3", apelido: "D3", papel: "auditor", tipos: ["auditar"] },
  { id: "desenvolvedor-5", apelido: "D5", papel: "auditor", tipos: ["auditar"] },
];
export const ESCOPO_LAB = { versao: "REGISTRO-ESCOPO/1", _leia: "escopo FICTÍCIO do laboratório SOL20-BOTAO-01 (D8)",
  repositorios: {
    "laboratorio/app-ficticio": { classe: "execucao", papel: "app fictício com o botão Consultar", ramos_protegidos: ["main"], ramos_canal: [] },
    "laboratorio/pareceres": { classe: "auditoria", papel: "pareceres do auditor do laboratório", ramos_protegidos: [], ramos_canal: [] },
  } };
