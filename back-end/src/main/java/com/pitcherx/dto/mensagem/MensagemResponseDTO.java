package com.pitcherx.dto.mensagem;

import java.time.Instant;
import java.util.List;

/**
 * @param conteudo    null quando a mensagem foi excluída (em fotos, é a legenda e pode ser "")
 * @param minha       true quando quem consulta é o remetente
 * @param dataEntrega quando chegou ao aparelho do destinatário (null = só enviada)
 * @param urlImagem   foto enviada na conversa (null = mensagem de texto)
 * @param resposta    mensagem citada ("responder"), quando houver
 * @param reacoes     reações com emoji, uma por participante
 */
public record MensagemResponseDTO(
        Long idMensagem,
        Long conversaId,
        Long remetenteId,
        String conteudo,
        Instant dataEnvio,
        boolean lida,
        Instant dataLeitura,
        Instant dataEdicao,
        boolean excluida,
        boolean minha,
        Instant dataEntrega,
        String urlImagem,
        RespostaMensagemDTO resposta,
        List<ReacaoMensagemDTO> reacoes
) {
}
