/**
 * Etapa "Informações pessoais" do cadastro — obrigatória depois da aprovação da foto de identidade.
 *
 * O cadastro em etapas termina com a administração aprovando a foto (a conta é ativada). A partir
 * daí, enquanto faltar alguma informação obrigatória do perfil, a pessoa só acessa
 * /auth/completar-cadastro: o login a leva para lá e as páginas protegidas (useRequireAuth) a
 * redirecionam de volta, inclusive quem digita /feed direto na barra de endereço.
 *
 * Informações obrigatórias:
 *  - profissionais: CPF/CNPJ e área de atuação (PerfilUsuario);
 *  - localização (Endereco).
 * A foto de perfil continua opcional.
 *
 * O backend não informa se o cadastro está completo, então a verificação consulta os próprios
 * registros da pessoa na API (nada de marca no navegador: o que vale é o que está salvo).
 * Administradores e contas só de empresa não passam pela etapa — o backend não deixa contas
 * EMPRESA salvarem perfil profissional.
 */

export interface PendenciasCadastro {
  /** Falta o perfil profissional (ou ele está sem CPF/CNPJ ou sem área de atuação). */
  profissional: boolean;
  /** Falta a localização. */
  localizacao: boolean;
}

/** Situação do cadastro para a proteção de rotas. */
export type SituacaoCadastro = "completo" | "pendente" | "verificando";

/** A conta precisa ter as informações pessoais completas para usar a plataforma? */
export function exigeInformacoesPessoais(roles: readonly string[] | null | undefined): boolean {
  const lista = roles ?? [];
  if (lista.includes("ADMIN")) return false;
  if (lista.includes("EMPRESA") && !lista.includes("USUARIO")) return false;
  return true;
}

type PerfilVerificavel = {
  identificador?: string | null;
  especialidade?: { idEspecialidade?: number | null } | null;
};

/** O que ainda falta, a partir dos registros salvos (null = não existe). */
export function pendenciasDoCadastro(dados: {
  perfil: PerfilVerificavel | null | undefined;
  endereco: unknown | null | undefined;
}): PendenciasCadastro {
  const perfil = dados.perfil;
  return {
    profissional: !perfil || !perfil.identificador?.trim() || !perfil.especialidade?.idEspecialidade,
    localizacao: !dados.endereco,
  };
}

export function cadastroCompleto(pendencias: PendenciasCadastro): boolean {
  return !pendencias.profissional && !pendencias.localizacao;
}

/**
 * Consulta na API o que falta no cadastro. Erros de rede/servidor são repassados: quem chama
 * NÃO deve liberar o acesso por causa de uma falha (a tela de completar cadastro mostra o erro
 * e permite tentar de novo).
 */
export async function consultarPendencias(
  idUsuario: number,
  buscar: {
    perfil: (idUsuario: number) => Promise<PerfilVerificavel | null>;
    endereco: (idUsuario: number) => Promise<unknown | null>;
  }
): Promise<PendenciasCadastro> {
  const [perfil, endereco] = await Promise.all([buscar.perfil(idUsuario), buscar.endereco(idUsuario)]);
  return pendenciasDoCadastro({ perfil, endereco });
}

/**
 * Situação usada pela proteção de rotas.
 *  - `cadastroCompleto` true: liberado (mesmo durante uma nova verificação em segundo plano);
 *  - verificação em andamento: aguarda o resultado (pode ter sido completado em outro aparelho);
 *  - senão, pendente — inclusive quando ainda não se sabe porque a consulta falhou: na dúvida,
 *    a pessoa vai para a tela de completar cadastro, que consulta os dados de novo e libera se
 *    estiver tudo certo.
 */
export function situacaoCadastro(dados: {
  exige: boolean;
  cadastroCompleto: boolean | undefined;
  verificando: boolean;
}): SituacaoCadastro {
  if (!dados.exige || dados.cadastroCompleto === true) return "completo";
  if (dados.verificando) return "verificando";
  return "pendente";
}

/** Endereço da etapa, preservando para onde a pessoa queria ir depois de concluir. */
export function caminhoCompletarCadastro(destino?: string | null): string {
  const params = new URLSearchParams({ aprovado: "1" });
  if (destino && destino !== "/" && !destino.startsWith("/auth/")) params.set("redirect", destino);
  return `/auth/completar-cadastro?${params.toString()}`;
}
