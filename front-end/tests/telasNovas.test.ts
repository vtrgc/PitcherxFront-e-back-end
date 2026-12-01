import { describe, expect, it, vi } from "vitest";
import {
  agruparPorPeriodo,
  categoriaNotificacao,
  contarPorCategoria,
  periodoNotificacao,
  tomNotificacao,
} from "../app/lib/notificacoes";
import {
  cadastroCompleto,
  caminhoCompletarCadastro,
  consultarPendencias,
  exigeInformacoesPessoais,
  pendenciasDoCadastro,
  situacaoCadastro,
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

describe("cadastro: informações pessoais obrigatórias depois da aprovação", () => {
  const perfilCompleto = { identificador: "123.456.789-09", especialidade: { idEspecialidade: 3 } };
  const endereco = { idEndereco: 1 };

  it("vale para contas de usuário, não para administradores nem contas só de empresa", () => {
    expect(exigeInformacoesPessoais(["USUARIO"])).toBe(true);
    expect(exigeInformacoesPessoais([])).toBe(true);
    expect(exigeInformacoesPessoais(["ADMIN"])).toBe(false);
    expect(exigeInformacoesPessoais(["USUARIO", "ADMIN"])).toBe(false);
    expect(exigeInformacoesPessoais(["EMPRESA"])).toBe(false);
    expect(exigeInformacoesPessoais(["EMPRESA", "USUARIO"])).toBe(true);
  });

  it("aponta o que falta: CPF/CNPJ e área de atuação, e a localização", () => {
    expect(pendenciasDoCadastro({ perfil: null, endereco: null })).toEqual({ profissional: true, localizacao: true });
    expect(pendenciasDoCadastro({ perfil: perfilCompleto, endereco: null })).toEqual({ profissional: false, localizacao: true });
    expect(pendenciasDoCadastro({ perfil: null, endereco })).toEqual({ profissional: true, localizacao: false });
    // Perfil sem CPF/CNPJ ou sem área de atuação não conta como preenchido.
    expect(pendenciasDoCadastro({ perfil: { ...perfilCompleto, identificador: " " }, endereco }).profissional).toBe(true);
    expect(pendenciasDoCadastro({ perfil: { ...perfilCompleto, especialidade: null }, endereco }).profissional).toBe(true);
    expect(cadastroCompleto(pendenciasDoCadastro({ perfil: perfilCompleto, endereco }))).toBe(true);
    expect(cadastroCompleto(pendenciasDoCadastro({ perfil: perfilCompleto, endereco: null }))).toBe(false);
  });

  it("consulta perfil e localização do próprio usuário na API", async () => {
    const perfil = vi.fn(async () => perfilCompleto);
    const end = vi.fn(async () => null);
    expect(await consultarPendencias(7, { perfil, endereco: end })).toEqual({ profissional: false, localizacao: true });
    expect(perfil).toHaveBeenCalledWith(7);
    expect(end).toHaveBeenCalledWith(7);
  });

  it("falha na consulta não libera o acesso (o erro é repassado)", async () => {
    await expect(
      consultarPendencias(7, {
        perfil: async () => {
          throw new Error("rede");
        },
        endereco: async () => endereco,
      })
    ).rejects.toThrow("rede");
  });

  it("proteção de rotas: só libera com o cadastro completo", () => {
    const base = { exige: true, verificando: false };
    expect(situacaoCadastro({ ...base, cadastroCompleto: true })).toBe("completo");
    expect(situacaoCadastro({ ...base, cadastroCompleto: false })).toBe("pendente");
    // Sem saber (consulta falhou): na dúvida, vai completar o cadastro.
    expect(situacaoCadastro({ ...base, cadastroCompleto: undefined })).toBe("pendente");
    // Consulta em andamento: espera o resultado em vez de mostrar o feed.
    expect(situacaoCadastro({ ...base, cadastroCompleto: undefined, verificando: true })).toBe("verificando");
    expect(situacaoCadastro({ ...base, cadastroCompleto: false, verificando: true })).toBe("verificando");
    // Completo continua liberado durante uma nova conferência em segundo plano.
    expect(situacaoCadastro({ ...base, cadastroCompleto: true, verificando: true })).toBe("completo");
    // Quem não precisa da etapa (admin, empresa) nunca é segurado.
    expect(situacaoCadastro({ exige: false, cadastroCompleto: undefined, verificando: true })).toBe("completo");
  });

  it("preserva o destino original na URL da etapa", () => {
    expect(caminhoCompletarCadastro()).toBe("/auth/completar-cadastro?aprovado=1");
    expect(caminhoCompletarCadastro("/feed")).toBe("/auth/completar-cadastro?aprovado=1&redirect=%2Ffeed");
    expect(caminhoCompletarCadastro("/projetos/3")).toBe("/auth/completar-cadastro?aprovado=1&redirect=%2Fprojetos%2F3");
    // Nunca volta para uma tela de autenticação.
    expect(caminhoCompletarCadastro("/auth/completar-cadastro")).toBe("/auth/completar-cadastro?aprovado=1");
  });
});
