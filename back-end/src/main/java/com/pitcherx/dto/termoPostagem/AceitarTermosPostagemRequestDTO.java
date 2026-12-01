package com.pitcherx.dto.termoPostagem;

import jakarta.validation.constraints.NotNull;

import java.util.List;

/** IDs dos termos de postagem que o usuário leu e aceitou (todos os cadastrados). */
public record AceitarTermosPostagemRequestDTO(
        @NotNull(message = "Informe os termos de postagem aceitos!") List<Long> termoIds
) {
}
