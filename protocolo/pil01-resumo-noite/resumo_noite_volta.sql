-- PIL-01: volta. A função não grava nada nem tem dependentes: tirá-la devolve o banco ao estado anterior. Sem CASCADE de propósito.
drop function if exists pts_hml.resumo_noite(timestamptz, timestamptz, timestamptz);
