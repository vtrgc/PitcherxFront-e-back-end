package com.pitcherx.dto.usuario;

import com.pitcherx.model.DocumentoIdentidade;

import java.time.Instant;

/**
 * Dados de um documento de identidade (sem o conteúdo). O arquivo é lido em
 * GET /usuario/{idUsuario}/documentos-identidade/{idDocumento}/arquivo — dono ou admin.
 */
public record DocumentoIdentidadeDTO(
        Long idDocumento,
        String categoria,
        String nomeOriginal,
        String tipoConteudo,
        Long tamanhoBytes,
        Instant dataEnvio
) {
    public static DocumentoIdentidadeDTO de(DocumentoIdentidade d) {
        return new DocumentoIdentidadeDTO(d.getIdDocumento(), d.getCategoria().name(), d.getNomeOriginal(),
                d.getTipoConteudo(), d.getTamanhoBytes(), d.getDataEnvio());
    }
}
