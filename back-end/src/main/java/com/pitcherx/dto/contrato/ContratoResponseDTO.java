package com.pitcherx.dto.contrato;

import java.time.LocalDateTime;

/**
 * Contrato com o estado da negociação que ele formaliza: valor acordado, status da proposta e
 * quem é cada parte (o criador formaliza e confirma; o autor da proposta acompanha).
 */
public record ContratoResponseDTO(
        Long idContrato,
        String tituloContrato,
        String descricaoContrato,
        LocalDateTime dataInicioContrato,
        LocalDateTime dataFimContrato,
        Boolean active,
        Long projetoId,
        Long propostaId,
        String statusContrato,
        Double valorContrato,
        String statusProposta,
        Long autorPropostaId,
        String autorPropostaNome,
        Long criadorProjetoId
) {

}
