package com.pitcherx.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** Um arquivo do envio atual de documentos de verificação de identidade de uma conta. */
@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "documento_identidade")
public class DocumentoIdentidade {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_documento")
    private Long idDocumento;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Enumerated(EnumType.STRING)
    @Column(name = "categoria", nullable = false, length = 30)
    private CategoriaDocumentoIdentidade categoria;

    /** Nome gerado no diretório privado (UUID + extensão). Nunca vem do cliente. */
    @Column(name = "nome_arquivo", nullable = false, unique = true, length = 80)
    private String nomeArquivo;

    /** Nome do arquivo no computador de quem enviou (só para exibição). */
    @Column(name = "nome_original", length = 255)
    private String nomeOriginal;

    @Column(name = "tipo_conteudo", nullable = false, length = 60)
    private String tipoConteudo;

    @Column(name = "tamanho_bytes", nullable = false)
    private Long tamanhoBytes;

    @Column(name = "data_envio", nullable = false)
    private Instant dataEnvio;
}
