package com.pitcherx.dto.usuario;

import com.pitcherx.dto.nivelconta.NivelContaResponseDTO;

import java.util.List;

/**
 * Item da fila de análise de identidade (admin). Mantém os campos de UsuarioResponseDTO que a
 * fila já usava e acrescenta o tipo de cadastro e os documentos do envio atual.
 * `urlComprovanteIdentidade` só existe nas contas que enviaram a foto antes desta versão.
 */
public record IdentidadePendenteDTO(
        Long idUsuario,
        String nomeUsuario,
        String emailUsuario,
        String urlImagemUsuario,
        String urlComprovanteIdentidade,
        String statusAnaliseIdentidade,
        Integer tentativasIdentidade,
        Boolean active,
        List<String> roles,
        NivelContaResponseDTO nivelConta,
        String tipoCadastro,
        List<DocumentoIdentidadeDTO> documentos
) {
}
