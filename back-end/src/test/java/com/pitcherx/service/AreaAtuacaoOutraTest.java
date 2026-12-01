package com.pitcherx.service;

import com.pitcherx.exceptions.BusinessException;
import com.pitcherx.model.Especialidade;
import com.pitcherx.model.PerfilUsuario;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** Área de atuação "Outros": a pessoa escreve a própria área (PerfilUsuarioService.aplicarAreaOutra). */
class AreaAtuacaoOutraTest {

    private static final Especialidade OUTROS = new Especialidade(99L, "Outros");
    private static final Especialidade DESIGN = new Especialidade(2L, "Design de Produto");

    @Test
    void reconheceOutrosSemDiferenciarMaiusculasNemEspacos() {
        assertTrue(PerfilUsuarioService.ehAreaOutros(OUTROS));
        assertTrue(PerfilUsuarioService.ehAreaOutros(new Especialidade(1L, "  OUTROS ")));
        assertFalse(PerfilUsuarioService.ehAreaOutros(DESIGN));
        assertFalse(PerfilUsuarioService.ehAreaOutros(null));
    }

    @Test
    void outrosGuardaAAreaEscrita() {
        PerfilUsuario perfil = new PerfilUsuario();
        PerfilUsuarioService.aplicarAreaOutra(perfil, OUTROS, "  Agronegócio  ", null);
        assertEquals("Agronegócio", perfil.getAreaAtuacaoOutra());
    }

    @Test
    void outrosSemAreaEscritaERecusado() {
        PerfilUsuario perfil = new PerfilUsuario();
        BusinessException e = assertThrows(BusinessException.class,
                () -> PerfilUsuarioService.aplicarAreaOutra(perfil, OUTROS, "   ", "Agronegócio"));
        assertEquals("AREA_ATUACAO_OUTRA_OBRIGATORIA", e.getErrorCode());
        assertThrows(BusinessException.class, () -> PerfilUsuarioService.aplicarAreaOutra(perfil, OUTROS, null, null));
    }

    @Test
    void atualizacaoSemOCampoMantemAAreaSalva() {
        PerfilUsuario perfil = new PerfilUsuario();
        PerfilUsuarioService.aplicarAreaOutra(perfil, OUTROS, null, "Agronegócio");
        assertEquals("Agronegócio", perfil.getAreaAtuacaoOutra());
    }

    @Test
    void outraEspecialidadeDescartaOTexto() {
        PerfilUsuario perfil = new PerfilUsuario();
        perfil.setAreaAtuacaoOutra("Agronegócio");
        PerfilUsuarioService.aplicarAreaOutra(perfil, DESIGN, "Agronegócio", "Agronegócio");
        assertNull(perfil.getAreaAtuacaoOutra());
    }
}
