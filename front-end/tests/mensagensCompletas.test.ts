import { describe, expect, it } from "vitest";
import {
  agruparReacoes,
  ehSomenteEmoji,
  mesclarMensagens,
  partesComLinks,
  previaMensagem,
  primeiroNome,
  statusEntrega,
  textoPresenca,
} from "../app/lib/mensagens";
import { Mensagem, MensagemNaTela } from "../app/types/Mensagem";

function msg(id: number, extra: Partial<MensagemNaTela> = {}): MensagemNaTela {
  return {
    idMensagem: id,
    conversaId: 1,
    remetenteId: 10,
    conteudo: `m${id}`,
    dataEnvio: "2026-11-17T12:00:00Z",
    lida: false,
    dataLeitura: null,
    dataEdicao: null,
    excluida: false,
    minha: true,
    ...extra,
  };
}

describe("mensagens: tiques, presença, emoji, links e reações", () => {
  it("tiques: enviando → enviada → entregue → lida (só nas minhas)", () => {
    expect(statusEntrega(msg(1, { estadoEnvio: "enviando" }))).toBe("enviando");
    expect(statusEntrega(msg(1, { estadoEnvio: "falhou" }))).toBe("falhou");
    expect(statusEntrega(msg(1))).toBe("enviada");
    expect(statusEntrega(msg(1, { dataEntrega: "2026-11-17T12:00:05Z" }))).toBe("entregue");
    expect(statusEntrega(msg(1, { dataEntrega: "2026-11-17T12:00:05Z", lida: true }))).toBe("lida");
    expect(statusEntrega(msg(1, { minha: false }))).toBeNull();
    expect(statusEntrega(msg(1, { excluida: true }))).toBeNull();
  });

  it("presença: digitando > online > visto por último (hoje, ontem, data)", () => {
    const agora = new Date(2026, 10, 19, 18, 0);
    expect(textoPresenca({ online: true }, true, agora)).toBe("digitando…");
    expect(textoPresenca({ online: true }, false, agora)).toBe("online");
    expect(textoPresenca({ online: false, ultimoAcesso: new Date(2026, 10, 19, 9, 5).toISOString() }, false, agora)).toBe(
      "visto por último hoje às 09:05"
    );
    expect(textoPresenca({ online: false, ultimoAcesso: new Date(2026, 10, 18, 22, 30).toISOString() }, false, agora)).toBe(
      "visto por último ontem às 22:30"
    );
    expect(textoPresenca({ online: false, ultimoAcesso: new Date(2026, 9, 2, 8, 0).toISOString() }, false, agora)).toBe(
      "visto por último em 02/10 às 08:00"
    );
    expect(textoPresenca({ online: false, ultimoAcesso: null }, false, agora)).toBe("");
    expect(textoPresenca(null)).toBe("");
  });

  it("só emoji (1 a 3) aparece grande; texto junto não", () => {
    expect(ehSomenteEmoji("👍")).toBe(true);
    expect(ehSomenteEmoji("❤️🔥🚀")).toBe(true);
    expect(ehSomenteEmoji("👍🏽")).toBe(true);
    expect(ehSomenteEmoji("😂😂😂😂")).toBe(false);
    expect(ehSomenteEmoji("ok 👍")).toBe(false);
    expect(ehSomenteEmoji("123")).toBe(false);
    expect(ehSomenteEmoji("")).toBe(false);
  });

  it("links: só http(s) e www viram link, sem a pontuação final", () => {
    expect(partesComLinks("veja https://exemplo.com/a?b=1.")).toEqual([
      { tipo: "texto", valor: "veja " },
      { tipo: "link", valor: "https://exemplo.com/a?b=1", href: "https://exemplo.com/a?b=1" },
      { tipo: "texto", valor: "." },
    ]);
    expect(partesComLinks("site www.pitcherx.com")[1]).toEqual({ tipo: "link", valor: "www.pitcherx.com", href: "https://www.pitcherx.com" });
    expect(partesComLinks("javascript:alert(1)")).toEqual([{ tipo: "texto", valor: "javascript:alert(1)" }]);
    expect(partesComLinks("sem link")).toEqual([{ tipo: "texto", valor: "sem link" }]);
  });

  it("reações agrupadas por emoji, marcando a minha", () => {
    expect(
      agruparReacoes([
        { emoji: "❤️", usuarioId: 1, minha: true },
        { emoji: "❤️", usuarioId: 2, minha: false },
        { emoji: "😂", usuarioId: 3, minha: false },
      ])
    ).toEqual([
      { emoji: "❤️", quantidade: 2, minha: true },
      { emoji: "😂", quantidade: 1, minha: false },
    ]);
    expect(agruparReacoes(undefined)).toEqual([]);
  });

  it("a atualização incremental detecta entrega, reação e foto apagada", () => {
    const atuais = [msg(1), msg(2)];
    expect(mesclarMensagens(atuais, [msg(1)] as Mensagem[])).toBe(atuais);
    expect(mesclarMensagens(atuais, [msg(1, { dataEntrega: "2026-11-17T12:01:00Z" })])).not.toBe(atuais);
    expect(mesclarMensagens(atuais, [msg(2, { reacoes: [{ emoji: "👍", usuarioId: 3, minha: false }] })])).not.toBe(atuais);
    const comFoto = [msg(3, { urlImagem: "/uploads/a.png" })];
    expect(mesclarMensagens(comFoto, [msg(3, { urlImagem: null, excluida: true, conteudo: null })])).not.toBe(comFoto);
  });

  it("prévia de foto e primeiro nome", () => {
    expect(previaMensagem(msg(1, { conteudo: "", urlImagem: "/x.png", minha: false }))).toBe("📷 Foto");
    expect(previaMensagem(msg(1, { conteudo: "Logo nova", urlImagem: "/x.png" }))).toBe("Você: 📷 Logo nova");
    expect(primeiroNome("  Ana Maria Souza ")).toBe("Ana");
    expect(primeiroNome(null)).toBe("");
  });
});
