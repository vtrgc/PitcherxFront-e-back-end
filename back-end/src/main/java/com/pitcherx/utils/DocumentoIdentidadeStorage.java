package com.pitcherx.utils;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Arquivos da verificação de identidade (fotos de documentos e PDFs).
 *
 * Ficam em um diretório PRIVADO (app.upload.documentos-dir), separado da pasta pública de
 * uploads — não há resource handler para ele. A leitura passa pelo controller, que confere se
 * quem pede é o dono da conta ou um administrador.
 */
@Component
public class DocumentoIdentidadeStorage {

    public static final long TAMANHO_MAXIMO_BYTES = 10L * 1024 * 1024;
    private static final String NOME_GERADO_REGEX = "[0-9a-fA-F-]{36}\\.(jpg|png|webp|pdf)";

    /** Extensão aceita → tipo de conteúdo gravado (a extensão do disco é normalizada). */
    private static final Map<String, String> TIPOS = Map.of(
            ".jpg", "image/jpeg",
            ".jpeg", "image/jpeg",
            ".png", "image/png",
            ".webp", "image/webp",
            ".pdf", "application/pdf");

    @Value("${app.upload.documentos-dir:./documentos-identidade}")
    private String diretorioDocumentos;

    /** Resultado de um arquivo salvo. */
    public record ArquivoSalvo(String nomeArquivo, String tipoConteudo, long tamanhoBytes, String nomeOriginal) {}

    /** Confere extensão, tamanho e assinatura (os primeiros bytes) sem gravar nada. */
    public void validar(MultipartFile arquivo) {
        if (arquivo == null || arquivo.isEmpty()) {
            throw new IllegalArgumentException("Um dos arquivos enviados está vazio.");
        }
        String nome = nomeExibicao(arquivo.getOriginalFilename());
        if (arquivo.getSize() > TAMANHO_MAXIMO_BYTES) {
            throw new IllegalArgumentException("O arquivo \"" + nome + "\" passa de 10 MB.");
        }
        String extensao = extensao(arquivo.getOriginalFilename());
        if (!TIPOS.containsKey(extensao)) {
            throw new IllegalArgumentException("O arquivo \"" + nome + "\" não é aceito. Envie JPG, PNG, WEBP ou PDF.");
        }
        try {
            if (!assinaturaValida(extensao, arquivo.getBytes())) {
                throw new IllegalArgumentException("O conteúdo de \"" + nome + "\" não corresponde a um arquivo " + extensao + " válido.");
            }
        } catch (IOException e) {
            throw new IllegalStateException("Não foi possível ler o arquivo enviado.", e);
        }
    }

    /** Valida e grava. O nome no disco é gerado aqui (nunca o nome enviado pelo cliente). */
    public ArquivoSalvo salvar(MultipartFile arquivo) {
        validar(arquivo);
        String extensao = extensao(arquivo.getOriginalFilename());
        String tipo = TIPOS.get(extensao);
        String extensaoDisco = ".jpeg".equals(extensao) ? ".jpg" : extensao;
        String nomeArquivo = UUID.randomUUID() + extensaoDisco;
        try {
            Path diretorio = diretorio();
            Files.createDirectories(diretorio);
            Files.write(diretorio.resolve(nomeArquivo), arquivo.getBytes(), StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
        } catch (IOException e) {
            throw new IllegalStateException("Erro ao salvar o documento.", e);
        }
        return new ArquivoSalvo(nomeArquivo, tipo, arquivo.getSize(), nomeExibicao(arquivo.getOriginalFilename()));
    }

    /** Caminho de um arquivo salvo, conferindo que o nome é um dos gerados e que fica no diretório. */
    public Path caminho(String nomeArquivo) {
        if (nomeArquivo == null || !nomeArquivo.matches(NOME_GERADO_REGEX)) {
            throw new IllegalArgumentException("Documento inválido.");
        }
        Path diretorio = diretorio();
        Path caminho = diretorio.resolve(nomeArquivo).normalize();
        if (!caminho.startsWith(diretorio)) {
            throw new IllegalArgumentException("Documento inválido.");
        }
        return caminho;
    }

    public void deletar(String nomeArquivo) {
        try {
            Files.deleteIfExists(caminho(nomeArquivo));
        } catch (IOException e) {
            throw new IllegalStateException("Erro ao apagar o documento.", e);
        }
    }

    /**
     * Ao fim da transação: se ela foi confirmada, apaga os arquivos substituídos; se foi desfeita,
     * apaga os que acabaram de ser gravados (o banco não aponta mais para eles).
     */
    public void limparAposTransacao(List<String> antigos, List<String> novos) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            throw new IllegalStateException("A troca de documentos exige uma transação ativa.");
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                List<String> apagar = status == STATUS_COMMITTED ? antigos : novos;
                for (String nome : apagar) {
                    try {
                        deletar(nome);
                    } catch (RuntimeException ignorado) {
                        // Arquivo órfão não pode derrubar a requisição que já terminou.
                    }
                }
            }
        });
    }

    private Path diretorio() {
        return Paths.get(diretorioDocumentos).toAbsolutePath().normalize();
    }

    private static String extensao(String nomeOriginal) {
        if (nomeOriginal == null || !nomeOriginal.contains(".")) {
            throw new IllegalArgumentException("Envie arquivos JPG, PNG, WEBP ou PDF.");
        }
        return nomeOriginal.substring(nomeOriginal.lastIndexOf('.')).toLowerCase();
    }

    /** Só o nome do arquivo (sem pastas), sem caracteres de controle e com no máximo 255 caracteres. */
    static String nomeExibicao(String nomeOriginal) {
        if (nomeOriginal == null) return "arquivo";
        String nome = nomeOriginal.replace('\\', '/');
        nome = nome.substring(nome.lastIndexOf('/') + 1).replaceAll("\\p{Cntrl}", "").trim();
        if (nome.isEmpty()) return "arquivo";
        return nome.length() > 255 ? nome.substring(nome.length() - 255) : nome;
    }

    private static boolean assinaturaValida(String extensao, byte[] c) {
        return switch (extensao) {
            case ".jpg", ".jpeg" -> c.length >= 3 && (c[0] & 0xFF) == 0xFF && (c[1] & 0xFF) == 0xD8 && (c[2] & 0xFF) == 0xFF;
            case ".png" -> c.length >= 8 && (c[0] & 0xFF) == 0x89 && c[1] == 'P' && c[2] == 'N' && c[3] == 'G'
                    && c[4] == 0x0D && c[5] == 0x0A && c[6] == 0x1A && c[7] == 0x0A;
            case ".webp" -> c.length >= 12 && c[0] == 'R' && c[1] == 'I' && c[2] == 'F' && c[3] == 'F'
                    && c[8] == 'W' && c[9] == 'E' && c[10] == 'B' && c[11] == 'P';
            case ".pdf" -> c.length >= 5 && c[0] == '%' && c[1] == 'P' && c[2] == 'D' && c[3] == 'F' && c[4] == '-';
            default -> false;
        };
    }
}
