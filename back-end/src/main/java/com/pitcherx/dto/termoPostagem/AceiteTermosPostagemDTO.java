package com.pitcherx.dto.termoPostagem;

import java.time.LocalDateTime;

/**
 * Situação do aceite dos termos de postagem do usuário logado.
 *
 * @param aceiteNecessario true quando o usuário precisa aceitar os termos antes de publicar
 *                         (existem termos cadastrados e ainda não há aceite registrado)
 * @param dataAceite       quando o aceite foi registrado (nulo se nunca aceitou)
 */
public record AceiteTermosPostagemDTO(
        boolean aceiteNecessario,
        LocalDateTime dataAceite
) {
}
