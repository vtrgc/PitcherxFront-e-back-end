package com.pitcherx.utils;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class DocumentoIdentidadeStorageTest {

    @TempDir
    Path diretorio;

    private DocumentoIdentidadeStorage storage;

    private static final byte[] PDF = "%PDF-1.4\n%fim".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0};
    private static final byte[] JPG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0};

    @BeforeEach
    void configurar() {
        storage = new DocumentoIdentidadeStorage();
        ReflectionTestUtils.setField(storage, "diretorioDocumentos", diretorio.toString());
    }

    private static MockMultipartFile arquivo(String nome, byte[] conteudo) {
        return new MockMultipartFile("arquivos", nome, "application/octet-stream", conteudo);
    }

    @Test
    void salvaPdfEImagensNoDiretorioPrivadoComNomeGerado() throws Exception {
        var pdf = storage.salvar(arquivo("RG completo.pdf", PDF));
        var png = storage.salvar(arquivo("frente.PNG", PNG));
        var jpg = storage.salvar(arquivo("verso.jpeg", JPG));

        assertEquals("application/pdf", pdf.tipoConteudo());
        assertEquals("image/png", png.tipoConteudo());
        assertEquals("image/jpeg", jpg.tipoConteudo());
        assertTrue(pdf.nomeArquivo().matches("[0-9a-f-]{36}\\.pdf"));
        assertTrue(jpg.nomeArquivo().endsWith(".jpg"), "extensão normalizada");
        assertEquals("RG completo.pdf", pdf.nomeOriginal());
        assertTrue(Files.exists(diretorio.resolve(pdf.nomeArquivo())));
        assertEquals(diretorio.resolve(png.nomeArquivo()).toAbsolutePath().normalize(), storage.caminho(png.nomeArquivo()));
    }

    @Test
    void rejeitaPdfFalsoEFormatosNaoAceitos() {
        assertThrows(IllegalArgumentException.class, () -> storage.salvar(arquivo("contrato.pdf", "<html>".getBytes())));
        assertThrows(IllegalArgumentException.class, () -> storage.salvar(arquivo("doc.exe", PDF)));
        assertThrows(IllegalArgumentException.class, () -> storage.salvar(arquivo("doc.svg", PDF)));
        assertThrows(IllegalArgumentException.class, () -> storage.salvar(arquivo("semextensao", PDF)));
        assertThrows(IllegalArgumentException.class, () -> storage.salvar(arquivo("vazio.pdf", new byte[0])));
    }

    @Test
    void rejeitaArquivoAcimaDe10Mb() {
        byte[] grande = new byte[(int) DocumentoIdentidadeStorage.TAMANHO_MAXIMO_BYTES + 1];
        System.arraycopy(PDF, 0, grande, 0, PDF.length);
        assertThrows(IllegalArgumentException.class, () -> storage.salvar(arquivo("grande.pdf", grande)));
    }

    @Test
    void naoAbreNomesForaDoPadraoGerado() {
        assertThrows(IllegalArgumentException.class, () -> storage.caminho("../application.yml"));
        assertThrows(IllegalArgumentException.class, () -> storage.caminho("..\\segredo.pdf"));
        assertThrows(IllegalArgumentException.class, () -> storage.caminho(null));
    }

    @Test
    void deletaArquivoSalvo() {
        var salvo = storage.salvar(arquivo("frente.png", PNG));
        storage.deletar(salvo.nomeArquivo());
        assertFalse(Files.exists(diretorio.resolve(salvo.nomeArquivo())));
    }

    @Test
    void nomeDeExibicaoSemPastasNemCaracteresDeControle() {
        assertEquals("rg.pdf", DocumentoIdentidadeStorage.nomeExibicao("C:\\fakepath\\rg.pdf"));
        assertEquals("rg.pdf", DocumentoIdentidadeStorage.nomeExibicao("../../rg.pdf"));
        assertEquals("rg.pdf", DocumentoIdentidadeStorage.nomeExibicao("r\u0000g.pdf"));
        assertEquals("arquivo", DocumentoIdentidadeStorage.nomeExibicao(null));
    }
}
