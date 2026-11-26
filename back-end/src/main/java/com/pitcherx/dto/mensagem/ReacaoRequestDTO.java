package com.pitcherx.dto.mensagem;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Reagir a uma mensagem (reagir de novo troca o emoji; para remover use DELETE). */
public record ReacaoRequestDTO(
        @NotBlank(message = "Escolha um emoji.")
        @Size(max = 32, message = "Emoji inválido.")
        String emoji
) {
}
