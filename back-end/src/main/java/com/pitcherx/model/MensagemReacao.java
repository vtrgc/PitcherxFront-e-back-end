package com.pitcherx.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** Reação com emoji a uma mensagem. Cada participante tem no máximo uma reação por mensagem. */
@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "mensagem_reacao",
        uniqueConstraints = @UniqueConstraint(name = "uk_reacao_mensagem_usuario", columnNames = {"mensagem_id", "usuario_id"}))
public class MensagemReacao {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_reacao")
    private Long idReacao;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "mensagem_id", nullable = false)
    private Mensagem mensagem;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Column(name = "emoji", nullable = false, length = 32)
    private String emoji;

    @Column(name = "data_reacao", nullable = false)
    private Instant dataReacao;
}
