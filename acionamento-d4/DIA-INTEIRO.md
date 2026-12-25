# Dia inteiro (00:00 a 24:00) sem parada à meia-noite

**Laboratório, 25/12/2026. Nada aplicado, ligado ou publicado.** Regra do D7 (`82e2bf1`, `adaptadores-d4-d8/operacao/dia_inteiro.sql`), agora dentro de `sql/d4_acionamento.sql`, letra por letra. Base: `3e2fb8c`.

- **O que muda:** só `pts_hml.d4_ac_janela`, e só para o horário de 00:00 a 24:00. Antes, nada novo era acionado das 23h35 à meia-noite.
- **Instalar:** nenhum passo novo. **Não aplicar mais `dia_inteiro.sql`**: ele recusa com "já aplicado" e, num roteiro que para no primeiro erro, interrompe a instalação.
- **Voltar só esta regra:** `sql/dia_inteiro_volta.sql`, cópia idêntica do arquivo do D7. O R1-A continua.
- **Reaplicar `d4_acionamento.sql`** liga as duas regras, o dia inteiro e o R1-A. Se uma delas estiver desfeita de propósito, rodar a volta dela de novo em seguida.
- **Não muda:** a janela assinada pelo Renato (no máximo 24 h, uma por vez), o teto das últimas 24 h e a validade mínima de 25 min da ordem.

Testes: `bash coordenacao-d4/testes/meia-noite/rodar.sh`. Saída em `evidencias/dia-inteiro.txt`.
