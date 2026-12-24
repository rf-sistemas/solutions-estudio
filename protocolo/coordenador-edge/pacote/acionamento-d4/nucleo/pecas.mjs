// D1 · troca acionamento-d4/nucleo/pecas.mjs SÓ dentro do pacote: as mesmas peças e os mesmos nomes, por import estático. O original lê pastas
// e variáveis de ambiente montadas por preparar.sh, que não existem numa Edge Function. passkeyDeTeste (laboratório) fica de fora.
import { registroReal, escopo } from "../../dados.mjs";
export * as Registro from "../../registro-agentes/registro-core.mjs";
export { distribuir } from "../../protocolo/maestro/distribuicao/distribuicao.mjs";
export { ESPECIALIDADES, DESENVOLVEDORES } from "../../protocolo/maestro/distribuicao/cenarios.mjs";
export { conferirConclusao } from "../../protocolo/maestro/ciclo/entrega.mjs";
export { salvarEstado, carregarEstado } from "../../protocolo/maestro/ciclo/estado.mjs";
export * as Ordens from "../../custodia/ordens-core.mjs";
export { classificarFila, conferirDuplicidade } from "../../autonomia-d4/fila/classificar.mjs";
export { lerEntrega, lerParecerVinculado } from "../../autonomia-d4/coordenacao/proximo-passo.mjs";
export { registroReal, escopo };
