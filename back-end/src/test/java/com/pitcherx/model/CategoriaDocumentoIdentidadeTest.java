package com.pitcherx.model;

import org.junit.jupiter.api.Test;

import java.util.Collections;
import java.util.List;

import static com.pitcherx.model.CategoriaDocumentoIdentidade.*;
import static org.junit.jupiter.api.Assertions.*;

class CategoriaDocumentoIdentidadeTest {

    private static final TipoCadastro PF = TipoCadastro.PESSOA_FISICA;
    private static final TipoCadastro PJ = TipoCadastro.EMPRESA;

    @Test
    void pessoaFisicaAceitaFrenteEVersoOuDocumentoCompleto() {
        assertDoesNotThrow(() -> validarConjunto(PF, List.of(FRENTE, VERSO)));
        assertDoesNotThrow(() -> validarConjunto(PF, List.of(FRENTE)));
        assertDoesNotThrow(() -> validarConjunto(PF, List.of(DOCUMENTO_COMPLETO)));
        assertDoesNotThrow(() -> validarConjunto(PF, List.of(FRENTE, VERSO, DOCUMENTO_COMPLETO, OUTRO, OUTRO)));
    }

    @Test
    void pessoaFisicaPrecisaDaFrenteOuDoDocumentoCompleto() {
        assertThrows(IllegalArgumentException.class, () -> validarConjunto(PF, List.of(VERSO)));
        assertThrows(IllegalArgumentException.class, () -> validarConjunto(PF, List.of(OUTRO)));
    }

    @Test
    void empresaAceitaCartaoCnpjContratoSocialEOutros() {
        assertDoesNotThrow(() -> validarConjunto(PJ, List.of(CARTAO_CNPJ)));
        assertDoesNotThrow(() -> validarConjunto(PJ, List.of(CONTRATO_SOCIAL, CONTRATO_SOCIAL)));
        assertDoesNotThrow(() -> validarConjunto(PJ, List.of(OUTRO)));
    }

    @Test
    void categoriasNaoMisturamTipos() {
        assertThrows(IllegalArgumentException.class, () -> validarConjunto(PJ, List.of(FRENTE)));
        assertThrows(IllegalArgumentException.class, () -> validarConjunto(PF, List.of(FRENTE, CARTAO_CNPJ)));
    }

    @Test
    void exigeTipoEAoMenosUmEAteDezArquivos() {
        assertThrows(IllegalArgumentException.class, () -> validarConjunto(null, List.of(FRENTE)));
        assertThrows(IllegalArgumentException.class, () -> validarConjunto(PF, List.of()));
        assertThrows(IllegalArgumentException.class,
                () -> validarConjunto(PJ, Collections.nCopies(MAXIMO_ARQUIVOS + 1, OUTRO)));
    }

    @Test
    void leTextoSemDiferenciarMaiusculas() {
        assertEquals(CARTAO_CNPJ, deTexto("cartao_cnpj"));
        assertEquals(OUTRO, deTexto(null));
        assertThrows(IllegalArgumentException.class, () -> deTexto("SELFIE"));
        assertEquals(TipoCadastro.EMPRESA, TipoCadastro.deTexto(" empresa "));
        assertNull(TipoCadastro.deTexto(""));
        assertThrows(IllegalArgumentException.class, () -> TipoCadastro.deTexto("ONG"));
    }
}
