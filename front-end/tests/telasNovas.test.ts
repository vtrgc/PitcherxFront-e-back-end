import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  agruparPorPeriodo,
  categoriaNotificacao,
  contarPorCategoria,
  periodoNotificacao,
  tomNotificacao,
} from "../app/lib/notificacoes";
import {
  caminhoInformacoesPessoais,
  etapaInformacoesVista,
  marcarEtapaInformacoesVista,
  precisaInformacoesPessoais,
} from "../app/lib/primeiroAcesso";
import { Notificacao, TIPO_NOTIFICACAO } from "../app/types/Conexao";

function notificacao(id: number, tipo: string, dataCriacao: string | null, lida = false): Notificacao {
  return { idNotificacao: id, titulo: `T${id}`, mensagem: "m", tipo, referenciaId: null, lida, dataCriacao };
}

describe("notificações: organização da tela", () => {
  const agora = new Date(2026, 10, 25, 15, 0, 0);

  it("agrupa os tipos do backend por assunto", () => {
    expect(categoriaNotificacao(TIPO_NOTIFICACAO.CONEXAO_SOLICITADA)).toBe("conexoes");
    expect(categoriaNotificacao(TIPO_NOTIFICACAO.CONTRAPROPOSTA_ACEITA)).toBe("negociacoes");
    expect(categoriaNotificacao(TIPO_NOTIFICACAO.IDENTIDADE_APROVADA)).toBe("conta");
    expect(categoriaNotificacao(TIPO_NOTIFICACAO.DENUNCIA_NOVA)).toBe("moderacao");
    expect(categoriaNotificacao("TIPO_FUTURO")).toBe("outras");
  });

  it("define o tom visual pelo resultado", () => {
    expect(tomNotificacao(TIPO_NOTIFICACAO.CONEXAO_ACEITA)).toBe("positivo");
    expect(tomNotificacao(TIPO_NOTIFICACAO.IDENTIDADE_REPROVADA)).toBe("negativo");
    expect(tomNotificacao(TIPO_NOTIFICACAO.DENUNCIA_APELACAO)).toBe("atencao");
    expect(tomNotificacao(TIPO_NOTIFICACAO.CONEXAO_SOLICITADA)).toBe("neutro");
  });

  it("separa por período (hoje, ontem, 7 dias, anteriores)", () => {
    expect(periodoNotificacao("2026-11-25T08:00:00", agora)).toBe("hoje");
    expect(periodoNotificacao("2026-11-24T23:59:00", agora)).toBe("ontem");
    expect(periodoNotificacao("2026-11-20T10:00:00", agora)).toBe("semana");
    expect(periodoNotificacao("2026-11-01T10:00:00", agora)).toBe("anteriores");
    expect(periodoNotificacao(null, agora)).toBe("anteriores");
  });

  it("mantém a ordem recebida dentro de cada grupo e omite grupos vazios", () => {
    const itens = [
      notificacao(4, TIPO_NOTIFICACAO.CONEXAO_ACEITA, "2026-11-25T10:00:00"),
      notificacao(3, TIPO_NOTIFICACAO.CONEXAO_ACEITA, "2026-11-25T09:00:00"),
      notificacao(1, TIPO_NOTIFICACAO.CONEXAO_ACEITA, "2026-10-01T09:00:00"),
    ];
    const grupos = agruparPorPeriodo(itens, agora);
    expect(grupos.map((g) => g.periodo)).toEqual(["hoje", "anteriores"]);
    expect(grupos[0].itens.map((n) => n.idNotificacao)).toEqual([4, 3]);
  });

  it("conta total e não lidas por assunto", () => {
    const c = contarPorCategoria([
      notificacao(1, TIPO_NOTIFICACAO.CONEXAO_SOLICITADA, null),
      notificacao(2, TIPO_NOTIFICACAO.CONEXAO_ACEITA, null, true),
      notificacao(3, TIPO_NOTIFICACAO.NIVEL_CONTA_ALTERADO, null),
    ]);
    expect(c.conexoes).toEqual({ total: 2, naoLidas: 1 });
    expect(c.conta).toEqual({ total: 1, naoLidas: 1 });
    expect(c.moderacao).toEqual({ total: 0, naoLidas: 0 });
  });
});

describe("cadastro: etapa de informações pessoais depois da aprovação", () => {
  beforeEach(() => {
    const dados = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => dados.get(k) ?? null,
        setItem: (k: string, v: string) => void dados.set(k, v),
        removeItem: (k: string) => void dados.delete(k),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("primeiro acesso sem perfil profissional leva à etapa", async () => {
    expect(await precisaInformacoesPessoais(7, async () => null)).toBe(true);
  });

  it("depois de vista, não aparece de novo (mesmo sem perfil)", async () => {
    marcarEtapaInformacoesVista(7);
    expect(etapaInformacoesVista(7)).toBe(true);
    expect(etapaInformacoesVista(8)).toBe(false);
    expect(await precisaInformacoesPessoais(7, async () => null)).toBe(false);
  });

  it("quem já tem perfil não passa pela etapa e fica marcado", async () => {
    expect(await precisaInformacoesPessoais(9, async () => ({ idPerfilUsuario: 1 }))).toBe(false);
    expect(etapaInformacoesVista(9)).toBe(true);
  });

  it("falha ao consultar o perfil nunca trava o login", async () => {
    expect(
      await precisaInformacoesPessoais(10, async () => {
        throw new Error("rede");
      })
    ).toBe(false);
  });

  it("preserva o destino original na URL da etapa", () => {
    expect(caminhoInformacoesPessoais()).toBe("/auth/completar-cadastro?aprovado=1");
    expect(caminhoInformacoesPessoais("/projetos/3")).toBe("/auth/completar-cadastro?aprovado=1&redirect=%2Fprojetos%2F3");
  });
});
