package com.pitcherx.dto.usuario;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/** Confirmação do e-mail durante o cadastro, antes de existir sessão (a conta ainda está inativa). */
public record VerificarEmailCadastroRequestDTO(
        @NotBlank(message = "Informe o e-mail da conta.")
        @Email(message = "E-mail inválido.")
        String emailUsuario,
        @NotBlank(message = "O código de verificação é obrigatório!")
        String codigoVerificacao
) {
}
