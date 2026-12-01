package com.pitcherx.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Table(name = "contrato")
public class Contrato {

    /** PENDENTE: formalizado pelo criador, aguardando a confirmação dele; ACEITE: confirmado (final). */
    public static final String PENDENTE = "PENDENTE";
    public static final String ACEITE = "ACEITE";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_contrato")
    private Long idContrato;

    @Column(name = "titulo_contrato", nullable = false)
    private String tituloContrato;

    @Column(name = "descricao_contrato", nullable = false)
    private String descricaoContrato;

    @Column(name = "data_inicio_contrato", nullable = false)
    private LocalDateTime dataInicioContrato;

    @Column(name = "data_fim_contrato", nullable = false)
    private LocalDateTime dataFimContrato;

    @Column(name = "active", nullable = false)
    private Boolean active;

    @ManyToOne
    @JoinColumn(name = "id_projeto", nullable = false)
    private Projeto projeto;

    @ManyToOne
    @JoinColumn(name = "id_proposta")
    private Proposta proposta;

    @Column(name = "status_contrato")
    private String statusContrato = PENDENTE;

    /** Valor acordado na negociação (copiado da proposta pelo servidor; não vem do cliente). */
    @Column(name = "valor_contrato")
    private Double valorContrato;

}
