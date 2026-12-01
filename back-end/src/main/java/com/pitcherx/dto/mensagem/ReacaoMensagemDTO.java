package com.pitcherx.dto.mensagem;

/** Uma reação com emoji. {@code minha} = foi o usuário que consulta quem reagiu. */
public record ReacaoMensagemDTO(
        String emoji,
        Long usuarioId,
        boolean minha
) {
}
