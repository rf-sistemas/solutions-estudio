// D8 · Demanda nº 20 · ATUALIZAÇÃO da função `estudio-joana` no HML para o canal D4 v5.1 (fe1f0a3). Substitui o wrapper da v4 (360bc6a).
// ORDEM: 1) SQL v5.1 do D4 (ROTEIRO-V5, passos 0–2); 2) MCP do D1 com o módulo do D4 v5.1 e loginMcp (senão estudio_responder é recusado);
// 3) este wrapper (implantar.sh). Sobre o banco v4 esta versão dá 503 a tudo. Volta: reimplantar o wrapper da v4 (../estudio-joana/), que
// funciona sobre o banco v5.1 (ensaiado). Não toca no estudio-motor; sem segredo novo (o C-2 continua desligado: /aprovacoes = 503).
import "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/441004eec3ee99a858e694feae8eb2690cc33115/estudio-integrado/canal-d4/implantacao/estudio-joana-v51/index.ts";
