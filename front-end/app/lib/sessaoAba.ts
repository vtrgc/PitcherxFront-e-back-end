/**
 * Sessão POR ABA: cada aba do navegador pode estar logada em uma conta diferente.
 *
 * Como funciona:
 *  - o token e os dados do usuário de cada aba ficam no `sessionStorage` (que é separado por aba
 *    e sobrevive ao recarregar a página);
 *  - o `localStorage` guarda só a "última conta que entrou neste navegador": uma aba NOVA começa
 *    logada nela (abrir um link em outra aba continua funcionando como antes);
 *  - sair em uma aba encerra só aquela aba. As outras continuam na conta delas.
 *
 * Para usar duas contas ao mesmo tempo: abra uma nova aba e use "Entrar com outra conta" (ou
 * abra /auth/login?outra-conta=1), que começa sem herdar a conta da última aba.
 *
 * Por que não um cookie / proxy do Next: cookies são compartilhados por todas as abas, então
 * a última conta que entrasse derrubaria as outras. O backend é stateless (JWT no header), e
 * cada aba envia o próprio token.
 */

/** Marca, na aba, que a pessoa saiu: a aba não volta a herdar a conta do navegador. */
const CHAVE_SAIU = "pitcherx:aba-sem-sessao";
/** Abre a página de login em uma aba que não herda a conta da última aba. */
export const PARAMETRO_OUTRA_CONTA = "outra-conta";

/** Chaves que formam a sessão (copiadas juntas quando uma aba nova herda a última conta). */
const CHAVES_SESSAO = ["pitcherx:token", "pitcherx:usuario"];

function armazenamento(tipo: "local" | "session"): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return (tipo === "local" ? window.localStorage : window.sessionStorage) ?? null;
  } catch {
    return null;
  }
}

function ler(s: Storage | null, chave: string): string | null {
  try {
    return s?.getItem(chave) ?? null;
  } catch {
    return null;
  }
}

function gravar(s: Storage | null, chave: string, valor: string) {
  try {
    s?.setItem(chave, valor);
  } catch {
    /* armazenamento indisponível (modo privado etc.) */
  }
}

function remover(s: Storage | null, chave: string) {
  try {
    s?.removeItem(chave);
  } catch {
    /* ignora */
  }
}

function pedidoDeOutraConta(): boolean {
  try {
    return new URLSearchParams(window.location.search).get(PARAMETRO_OUTRA_CONTA) === "1";
  } catch {
    return false;
  }
}

/**
 * Aba recém-aberta (sem sessão própria e sem ter saído): herda a última conta do navegador.
 * Chamado antes de toda leitura, então qualquer ponto do app que leia o token já vê a herança.
 */
function herdarSeAbaNova(aba: Storage) {
  if (ler(aba, CHAVES_SESSAO[0]) || ler(aba, CHAVE_SAIU)) return;
  if (pedidoDeOutraConta()) {
    gravar(aba, CHAVE_SAIU, "1");
    return;
  }
  const navegador = armazenamento("local");
  for (const chave of CHAVES_SESSAO) {
    const valor = ler(navegador, chave);
    if (valor) gravar(aba, chave, valor);
  }
}

export function lerDaSessao(chave: string): string | null {
  const aba = armazenamento("session");
  // Sem sessionStorage (ambientes de teste, navegadores muito restritos): comportamento antigo.
  if (!aba) return ler(armazenamento("local"), chave);
  herdarSeAbaNova(aba);
  return ler(aba, chave);
}

export function gravarNaSessao(chave: string, valor: string) {
  const aba = armazenamento("session");
  const navegador = armazenamento("local");
  if (!aba) {
    gravar(navegador, chave, valor);
    return;
  }
  gravar(aba, chave, valor);
  remover(aba, CHAVE_SAIU);
  // O token (login) vira a "última conta" do navegador, herdada pelas próximas abas. Os demais
  // dados só acompanham se o navegador ainda estiver na mesma conta desta aba — senão uma aba
  // antiga sobrescreveria os dados da conta que entrou depois em outra aba.
  const [chaveToken] = CHAVES_SESSAO;
  if (chave === chaveToken || ler(navegador, chaveToken) === ler(aba, chaveToken)) gravar(navegador, chave, valor);
}

/**
 * Remove a chave só desta aba. No navegador ela só sai se ainda for a desta aba — assim, sair
 * de uma conta não desloga quem abrir uma aba nova com outra conta que entrou depois.
 */
export function removerDaSessao(chave: string) {
  const aba = armazenamento("session");
  const navegador = armazenamento("local");
  if (!aba) {
    remover(navegador, chave);
    return;
  }
  const valorDaAba = ler(aba, chave);
  remover(aba, chave);
  gravar(aba, CHAVE_SAIU, "1");
  if (valorDaAba !== null && ler(navegador, chave) === valorDaAba) remover(navegador, chave);
}
