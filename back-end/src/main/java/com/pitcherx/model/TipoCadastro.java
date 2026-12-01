package com.pitcherx.model;

/** Como a conta se cadastrou: define os documentos pedidos na verificação de identidade. */
public enum TipoCadastro {
    PESSOA_FISICA,
    EMPRESA;

    /** Aceita "PESSOA_FISICA"/"EMPRESA" (sem diferenciar maiúsculas); null para valor ausente. */
    public static TipoCadastro deTexto(String valor) {
        if (valor == null || valor.isBlank()) return null;
        try {
            return TipoCadastro.valueOf(valor.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Tipo de cadastro inválido. Use PESSOA_FISICA ou EMPRESA.");
        }
    }
}
