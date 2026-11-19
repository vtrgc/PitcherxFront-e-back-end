import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Sessão por aba: duas abas no mesmo navegador = um localStorage compartilhado e um
 * sessionStorage para cada aba. Os testes trocam o sessionStorage para simular a troca de aba.
 */
class StorageMemoria {
  dados = new Map<string, string>();
  getItem(k: string) {
    return this.dados.has(k) ? this.dados.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.dados.set(k, v);
  }
  removeItem(k: string) {
    this.dados.delete(k);
  }
}

const TOKEN = "pitcherx:token";
const USUARIO = "pitcherx:usuario";
let navegador: StorageMemoria;
const janela = { localStorage: null as unknown as StorageMemoria, sessionStorage: null as unknown as StorageMemoria, location: { search: "" } };

function abrirAba(search = "") {
  janela.sessionStorage = new StorageMemoria();
  janela.location.search = search;
  return janela.sessionStorage;
}
function irPara(aba: StorageMemoria) {
  janela.sessionStorage = aba;
  janela.location.search = "";
}

beforeEach(() => {
  navegador = new StorageMemoria();
  janela.localStorage = navegador;
  abrirAba();
  vi.stubGlobal("window", janela);
});

afterEach(() => vi.unstubAllGlobals());

describe("lib/sessaoAba", () => {
  it("uma aba nova herda a última conta; cada aba depois segue a sua", async () => {
    const { gravarNaSessao, lerDaSessao } = await import("../app/lib/sessaoAba");
    const abaA = janela.sessionStorage;
    gravarNaSessao(TOKEN, "token-ana");
    gravarNaSessao(USUARIO, '{"id":1}');

    const abaB = abrirAba();
    expect(lerDaSessao(TOKEN)).toBe("token-ana"); // herdou
    gravarNaSessao(TOKEN, "token-bruno"); // entrou com outra conta na aba B
    gravarNaSessao(USUARIO, '{"id":2}');

    irPara(abaA);
    expect(lerDaSessao(TOKEN)).toBe("token-ana"); // a aba A continua na conta dela
    expect(lerDaSessao(USUARIO)).toBe('{"id":1}');
    irPara(abaB);
    expect(lerDaSessao(TOKEN)).toBe("token-bruno");
    expect(navegador.getItem(TOKEN)).toBe("token-bruno"); // a próxima aba nova herda a última
  });

  it("sair numa aba não desloga as outras", async () => {
    const { gravarNaSessao, lerDaSessao, removerDaSessao } = await import("../app/lib/sessaoAba");
    const abaA = janela.sessionStorage;
    gravarNaSessao(TOKEN, "token-ana");
    abrirAba();
    expect(lerDaSessao(TOKEN)).toBe("token-ana");
    removerDaSessao(TOKEN); // "Sair" na aba B
    expect(lerDaSessao(TOKEN)).toBeNull(); // a aba B não volta a herdar
    irPara(abaA);
    expect(lerDaSessao(TOKEN)).toBe("token-ana");
  });

  it("sair não apaga a conta que outra aba gravou depois", async () => {
    const { gravarNaSessao, lerDaSessao, removerDaSessao } = await import("../app/lib/sessaoAba");
    const abaA = janela.sessionStorage;
    gravarNaSessao(TOKEN, "token-ana");
    abrirAba();
    gravarNaSessao(TOKEN, "token-bruno");
    irPara(abaA);
    removerDaSessao(TOKEN); // Ana sai na aba A
    expect(navegador.getItem(TOKEN)).toBe("token-bruno");
    abrirAba();
    expect(lerDaSessao(TOKEN)).toBe("token-bruno");
  });

  it("dados de uma aba antiga não sobrescrevem a última conta do navegador", async () => {
    const { gravarNaSessao } = await import("../app/lib/sessaoAba");
    const abaA = janela.sessionStorage;
    gravarNaSessao(TOKEN, "token-ana");
    abrirAba();
    gravarNaSessao(TOKEN, "token-bruno");
    gravarNaSessao(USUARIO, '{"id":2}');
    irPara(abaA);
    gravarNaSessao(USUARIO, '{"id":1,"foto":"nova"}'); // sincronização da aba da Ana
    expect(navegador.getItem(USUARIO)).toBe('{"id":2}');
    expect(janela.sessionStorage.getItem(USUARIO)).toBe('{"id":1,"foto":"nova"}');
  });

  it("'Entrar com outra conta' abre a aba sem herdar a sessão", async () => {
    const { gravarNaSessao, lerDaSessao } = await import("../app/lib/sessaoAba");
    gravarNaSessao(TOKEN, "token-ana");
    abrirAba("?outra-conta=1");
    expect(lerDaSessao(TOKEN)).toBeNull();
    gravarNaSessao(TOKEN, "token-bruno");
    expect(lerDaSessao(TOKEN)).toBe("token-bruno");
  });
});
