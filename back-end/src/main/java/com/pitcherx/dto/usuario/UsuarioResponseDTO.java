package com.pitcherx.dto.usuario;

import com.pitcherx.dto.nivelconta.NivelContaResponseDTO;
import com.pitcherx.model.Role;

import java.util.List;

public record UsuarioResponseDTO(
        Long idUsuario,
        String nomeUsuario,
        String emailUsuario,
        String telefoneUsuario,
        String urlImagemUsuario,
        String urlVideoUsuario,
        String urlComprovanteIdentidade,
        String statusAnaliseIdentidade,
        Integer tentativasIdentidade,
        Boolean active,
        List<String> roles,
        NivelContaResponseDTO nivelConta,
        // PESSOA_FISICA | EMPRESA (null nas contas anteriores à escolha)
        String tipoCadastro
) {

}
