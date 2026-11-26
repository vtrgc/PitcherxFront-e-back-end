package com.pitcherx.dto.mensagem;

import java.time.Instant;

/**
 * Pessoa com quem o usuário pode conversar: uma conexão ACEITA em qualquer sentido.
 *
 * @param segueVoce  é seguidor do usuário (conexão aceita dele para o usuário)
 * @param voceSegue  o usuário segue essa pessoa (conexão aceita do usuário para ela)
 * @param conversaId conversa já existente entre os dois (null = ainda não conversaram)
 */
public record ContatoMensagemDTO(
        Long idUsuario,
        String nomeUsuario,
        String urlImagemUsuario,
        boolean segueVoce,
        boolean voceSegue,
        boolean online,
        Instant ultimoAcesso,
        Long conversaId
) {
}
