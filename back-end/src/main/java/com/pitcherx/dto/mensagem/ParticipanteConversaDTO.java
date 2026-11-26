package com.pitcherx.dto.mensagem;

import java.time.Instant;

/**
 * Dados públicos da outra pessoa da conversa (sem e-mail, telefone ou documento).
 *
 * @param online       teve atividade na plataforma no último minuto
 * @param ultimoAcesso "visto por último" (null = sem registro)
 */
public record ParticipanteConversaDTO(
        Long idUsuario,
        String nomeUsuario,
        String urlImagemUsuario,
        boolean online,
        Instant ultimoAcesso
) {
}
