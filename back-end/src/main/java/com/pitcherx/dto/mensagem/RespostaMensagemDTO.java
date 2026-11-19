package com.pitcherx.dto.mensagem;

/**
 * Resumo da mensagem citada em uma resposta (o bloco com a barra colorida dentro do balão).
 *
 * @param conteudo trecho do texto (null se a mensagem citada foi apagada)
 * @param temImagem a mensagem citada é uma foto
 */
public record RespostaMensagemDTO(
        Long idMensagem,
        Long remetenteId,
        String conteudo,
        boolean temImagem,
        boolean excluida,
        boolean minha
) {
}
