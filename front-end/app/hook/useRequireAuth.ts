"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { caminhoCompletarCadastro, exigeInformacoesPessoais, situacaoCadastro } from "../lib/primeiroAcesso";

/**
 * Área de uma página:
 *  - "usuario": exclusiva de usuários comuns (feed, criação de projetos...). Administradores
 *    são levados ao dashboard, conforme a regra de negócio do PitcherX.
 *  - "autenticado": qualquer usuário logado (inclusive administradores).
 */
export type AreaPagina = "usuario" | "autenticado";

export interface OpcoesRequireAuth {
  /**
   * A página funciona com o cadastro incompleto (só a própria tela de completar cadastro).
   * Nas demais, quem ainda não salvou as informações obrigatórias do perfil é levado a ela.
   */
  permitirCadastroIncompleto?: boolean;
}

/**
 * Proteção de rotas no cliente. Isso só controla a NAVEGAÇÃO: a autorização real
 * continua sendo feita pelo backend em cada requisição.
 */
export function useRequireAuth(area: AreaPagina = "autenticado", opcoes: OpcoesRequireAuth = {}) {
  const { usuario, isAuthenticated, isLoading, isAdmin, sessaoExpirada, verificandoCadastro } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const permitirCadastroIncompleto = !!opcoes.permitirCadastroIncompleto;

  const bloqueadoParaAdmin = area === "usuario" && isAdmin;
  // Conta desativada, ou ativa mas sem o código do e-mail digitado (o backend pede o código
  // para completar o cadastro): a interface só libera as páginas depois da verificação.
  const aguardandoVerificacao = isAuthenticated && (usuario?.isActive === false || usuario?.verificado === false);
  // Depois da aprovação da identidade: informações obrigatórias do perfil ainda não salvas.
  const cadastro = situacaoCadastro({
    exige: isAuthenticated && !!usuario && exigeInformacoesPessoais(usuario.roles),
    cadastroCompleto: usuario?.cadastroCompleto,
    verificando: verificandoCadastro,
  });
  const segurarPorCadastro = !permitirCadastroIncompleto && cadastro !== "completo";

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      const params = new URLSearchParams();
      if (pathname && pathname !== "/") params.set("redirect", pathname);
      if (sessaoExpirada) params.set("expirada", "1");
      const query = params.toString();
      router.replace(`/auth/login${query ? `?${query}` : ""}`);
      return;
    }
    if (aguardandoVerificacao) {
      const params = new URLSearchParams();
      // Código ainda não digitado = primeiro acesso: depois dele vem "Completar cadastro".
      if (usuario?.verificado === false) params.set("novo", "1");
      if (pathname && pathname !== "/") params.set("redirect", pathname);
      const query = params.toString();
      router.replace(`/auth/verificar-conta${query ? `?${query}` : ""}`);
      return;
    }
    if (bloqueadoParaAdmin) {
      router.replace("/admin");
      return;
    }
    if (!permitirCadastroIncompleto && cadastro === "pendente") {
      router.replace(caminhoCompletarCadastro(pathname));
    }
  }, [
    isLoading,
    isAuthenticated,
    bloqueadoParaAdmin,
    aguardandoVerificacao,
    router,
    pathname,
    sessaoExpirada,
    usuario?.verificado,
    permitirCadastroIncompleto,
    cadastro,
  ]);

  return {
    usuario,
    isAdmin,
    pronto: !isLoading && isAuthenticated && !bloqueadoParaAdmin && !aguardandoVerificacao && !segurarPorCadastro,
  };
}
