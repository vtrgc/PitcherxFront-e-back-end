package com.pitcherx.model;

import java.util.Collection;
import java.util.EnumSet;
import java.util.Set;

/**
 * O que cada arquivo enviado na verificação de identidade representa.
 *
 * Pessoa física: documento de identificação (RG ou CNH) — foto da frente, foto do verso e/ou o
 * documento completo (PDF ou foto). Empresa: cartão CNPJ, contrato social. "Outro" vale para os
 * dois tipos (documentos complementares).
 */
public enum CategoriaDocumentoIdentidade {
    FRENTE(EnumSet.of(TipoCadastro.PESSOA_FISICA)),
    VERSO(EnumSet.of(TipoCadastro.PESSOA_FISICA)),
    DOCUMENTO_COMPLETO(EnumSet.of(TipoCadastro.PESSOA_FISICA)),
    CARTAO_CNPJ(EnumSet.of(TipoCadastro.EMPRESA)),
    CONTRATO_SOCIAL(EnumSet.of(TipoCadastro.EMPRESA)),
    OUTRO(EnumSet.allOf(TipoCadastro.class));

    /** Quantidade máxima de arquivos em um envio. */
    public static final int MAXIMO_ARQUIVOS = 10;

    private final Set<TipoCadastro> tipos;

    CategoriaDocumentoIdentidade(Set<TipoCadastro> tipos) {
        this.tipos = tipos;
    }

    public boolean aceita(TipoCadastro tipo) {
        return tipos.contains(tipo);
    }

    public static CategoriaDocumentoIdentidade deTexto(String valor) {
        if (valor == null || valor.isBlank()) return OUTRO;
        try {
            return CategoriaDocumentoIdentidade.valueOf(valor.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Categoria de documento inválida: " + valor);
        }
    }

    /**
     * Regras do conjunto enviado. Pessoa física precisa da frente do documento ou do documento
     * completo (o verso sozinho não identifica ninguém); empresa precisa de ao menos um documento.
     * Lança IllegalArgumentException com a mensagem para o usuário.
     */
    public static void validarConjunto(TipoCadastro tipo, Collection<CategoriaDocumentoIdentidade> categorias) {
        if (tipo == null) {
            throw new IllegalArgumentException("Informe se o cadastro é de pessoa física ou de empresa.");
        }
        if (categorias == null || categorias.isEmpty()) {
            throw new IllegalArgumentException("Envie ao menos um documento.");
        }
        if (categorias.size() > MAXIMO_ARQUIVOS) {
            throw new IllegalArgumentException("Envie no máximo " + MAXIMO_ARQUIVOS + " arquivos de uma vez.");
        }
        for (CategoriaDocumentoIdentidade c : categorias) {
            if (!c.aceita(tipo)) {
                throw new IllegalArgumentException(tipo == TipoCadastro.EMPRESA
                        ? "Para empresas, envie cartão CNPJ, contrato social ou outros documentos oficiais."
                        : "Para pessoa física, envie a frente, o verso ou o documento completo (RG ou CNH).");
            }
        }
        if (tipo == TipoCadastro.PESSOA_FISICA
                && !categorias.contains(FRENTE) && !categorias.contains(DOCUMENTO_COMPLETO)) {
            throw new IllegalArgumentException("Envie a foto da frente do documento ou o documento completo em PDF.");
        }
    }
}
