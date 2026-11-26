/**
 * Etapa "Informações pessoais" do cadastro, depois da aprovação da foto de identidade.
 *
 * O cadastro em etapas termina com a administração aprovando a foto (a conta é ativada e
 * chega um e-mail). No primeiro acesso depois disso, a pessoa é levada à tela que já existe
 * em /auth/completar-cadastro (foto de perfil, dados profissionais e localização).
 *
 * O backend não guarda "já passou por essa etapa", então o front usa duas pistas:
 *  - a conta ainda não tem perfil profissional (GET /perfil-usuario filtrado);
 *  - esta pessoa ainda não viu a etapa neste navegador (marca no localStorage, por usuário).
 * Assim a etapa aparece uma única vez e "Fazer isso depois" não vira um bloqueio a cada login.
 */

const PREFIXO = "pitcherx:etapa-informacoes-pessoais:";

function chave(idUsuario: number) {
  return `${PREFIXO}${idUsuario}`;
}

/** true quando a etapa já foi mostrada a este usuário neste navegador. */
export function etapaInformacoesVista(idUsuario: number): boolean {
  try {
    return window.localStorage.getItem(chave(idUsuario)) === "1";
  } catch {
    // Sem armazenamento (modo privado bloqueado): não insiste em mostrar a etapa.
    return true;
  }
}

/** Marca a etapa como vista (chamado quando a tela de informações pessoais abre). */
export function marcarEtapaInformacoesVista(idUsuario: number) {
  try {
    window.localStorage.setItem(chave(idUsuario), "1");
  } catch {
    /* ignora */
  }
}

/** Monta o endereço da etapa, preservando para onde a pessoa queria ir depois. */
export function caminhoInformacoesPessoais(destino?: string | null): string {
  const params = new URLSearchParams({ aprovado: "1" });
  if (destino) params.set("redirect", destino);
  return `/auth/completar-cadastro?${params.toString()}`;
}

/**
 * Depois do login de uma conta aprovada: decide se a pessoa passa pela etapa de informações
 * pessoais. Qualquer falha ao consultar o perfil libera o acesso normal (nunca trava o login).
 */
export async function precisaInformacoesPessoais(
  idUsuario: number,
  buscarPerfil: (idUsuario: number) => Promise<unknown | null>
): Promise<boolean> {
  if (etapaInformacoesVista(idUsuario)) return false;
  try {
    const perfil = await buscarPerfil(idUsuario);
    if (perfil) {
      // Já tem as informações (ex.: preencheu em outro aparelho): não mostra mais.
      marcarEtapaInformacoesVista(idUsuario);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
