package com.pitcherx.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Table(name = "proposta")
public class Proposta {

    /**
     * Ciclo de vida da proposta (sincronizado com contraproposta e contrato):
     *  PENDENTE  -> em negociação (o criador pode aceitar, recusar ou contrapropor);
     *  ACORDADA  -> termos e valor fechados (aceite do criador ou contraproposta aceita pelo autor);
     *               o criador formaliza e confirma o contrato;
     *  ACEITA    -> contrato confirmado: autor vinculado como sócio e valor somado ao arrecadado;
     *  RECUSADA  -> negociação encerrada pelo criador.
     */
    public static final String PENDENTE = "PENDENTE";
    public static final String ACORDADA = "ACORDADA";
    public static final String ACEITA = "ACEITA";
    public static final String RECUSADA = "RECUSADA";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_proposta")
    private Long idProposta;

    @Column(name = "descricao_proposta", nullable = false)
    private String descricaoProposta;

    @Column(name = "valor_proposta", nullable = true)
    private Double valorProposta;

    @ManyToOne
    @JoinColumn(name = "projeto_id", nullable = false)
    private Projeto projeto;

    @ManyToOne
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Column(name = "status_proposta", nullable = false)
    private String statusProposta = PENDENTE;

}
