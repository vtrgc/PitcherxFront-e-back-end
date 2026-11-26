package com.pitcherx.dto.usuario;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/** Pedido de um novo código de verificação durante o cadastro (sem sessão). */
public record ReenviarCodigoCadastroRequestDTO(
        @NotBlank(message = "Informe o e-mail da conta.")
        @Email(message = "E-mail inválido.")
        String emailUsuario
) {
}
