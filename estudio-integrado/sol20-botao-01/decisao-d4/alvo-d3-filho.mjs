// processo filho do REC-3 (suíte do D3): roda um ciclo do D8 sobre o laboratório do pai, ligado à MESMA Central do D4, até ser morto com SIGKILL
import { REPOS } from "../portas/git-lab.mjs"; REPOS["laboratorio/outro-projeto"] = "outro-projeto.git";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
const L = await montarLaboratorio({ dir: process.argv[2], decisao: "d4" }); console.log("pronto"); await L.fluxo().ciclo(); await fecharNavegador();
