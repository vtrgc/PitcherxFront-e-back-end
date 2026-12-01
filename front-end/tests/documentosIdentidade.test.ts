import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ESPACOS_POR_TIPO,
  MAXIMO_ARQUIVOS,
  TAMANHO_MAXIMO_DOCUMENTO,
  documentoDoTipoCadastro,
  ehPdf,
  formatarTamanho,
  ordenarDocumentos,
  rotuloCategoria,
  validarArquivoDocumento,
  validarEnvioDocumentos,
} from "../app/lib/documentosIdentidade";
import { profissionalInicial, validarProfissional } from "../app/lib/perfil";

const CPF_VALIDO = "529.982.247-25";
const CNPJ_VALIDO = "11.222.333/0001-81";

describe("documentos de identidade: tipos e categorias", () => {
  it("pessoa física: frente, verso, documento completo e outros; empresa: cartão CNPJ, contrato social e outros", () => {
    expect(ESPACOS_POR_TIPO.PESSOA_FISICA.map((e) => e.categoria)).toEqual(["FRENTE", "VERSO", "DOCUMENTO_COMPLETO", "OUTRO"]);
    expect(ESPACOS_POR_TIPO.EMPRESA.map((e) => e.categoria)).toEqual(["CARTAO_CNPJ", "CONTRATO_SOCIAL", "OUTRO"]);
    // Frente e verso são fotos (uma cada); o PDF vai no documento completo.
    const frente = ESPACOS_POR_TIPO.PESSOA_FISICA[0];
    expect(frente.aceitaPdf).toBe(false);
    expect(frente.multiplo).toBe(false);
    expect(ESPACOS_POR_TIPO.PESSOA_FISICA[2].aceitaPdf).toBe(true);
    expect(ESPACOS_POR_TIPO.EMPRESA.every((e) => e.aceitaPdf && e.multiplo)).toBe(true);
  });

  it("valida formato e tamanho de cada arquivo", () => {
    expect(validarArquivoDocumento({ name: "rg.PDF", size: 100, type: "application/pdf" }, true)).toBeNull();
    expect(validarArquivoDocumento({ name: "frente.jpeg", size: 100, type: "image/jpeg" }, false)).toBeNull();
    expect(validarArquivoDocumento({ name: "rg.pdf", size: 100, type: "application/pdf" }, false)).toMatch(/Documento completo/);
    expect(validarArquivoDocumento({ name: "doc.docx", size: 100, type: "" }, true)).toMatch(/não é aceito/);
    expect(validarArquivoDocumento({ name: "grande.pdf", size: TAMANHO_MAXIMO_DOCUMENTO + 1, type: "application/pdf" }, true)).toMatch(/10 MB/);
    expect(validarArquivoDocumento({ name: "vazio.png", size: 0, type: "image/png" }, true)).toMatch(/vazio/);
  });

  it("regras do envio: as mesmas do backend", () => {
    expect(validarEnvioDocumentos(null, [{ categoria: "FRENTE" }])).toMatch(/pessoa física ou de empresa/);
    expect(validarEnvioDocumentos("PESSOA_FISICA", [])).not.toBeNull();
    expect(validarEnvioDocumentos("PESSOA_FISICA", [{ categoria: "FRENTE" }, { categoria: "VERSO" }])).toBeNull();
    expect(validarEnvioDocumentos("PESSOA_FISICA", [{ categoria: "DOCUMENTO_COMPLETO" }])).toBeNull();
    expect(validarEnvioDocumentos("PESSOA_FISICA", [{ categoria: "VERSO" }])).toMatch(/frente/);
    expect(validarEnvioDocumentos("PESSOA_FISICA", [{ categoria: "FRENTE" }, { categoria: "CARTAO_CNPJ" }])).not.toBeNull();
    expect(validarEnvioDocumentos("EMPRESA", [{ categoria: "CONTRATO_SOCIAL" }])).toBeNull();
    expect(validarEnvioDocumentos("EMPRESA", [{ categoria: "OUTRO" }])).toBeNull();
    expect(validarEnvioDocumentos("EMPRESA", [{ categoria: "FRENTE" }])).not.toBeNull();
    expect(validarEnvioDocumentos("EMPRESA", Array.from({ length: MAXIMO_ARQUIVOS + 1 }, () => ({ categoria: "OUTRO" as const })))).toMatch(
      /no máximo/
    );
  });

  it("ajudantes de exibição", () => {
    expect(ehPdf({ type: "application/pdf" })).toBe(true);
    expect(ehPdf({ tipoConteudo: "image/png" })).toBe(false);
    expect(ehPdf({ nomeOriginal: "contrato.pdf" })).toBe(true);
    expect(rotuloCategoria("CARTAO_CNPJ")).toBe("Cartão CNPJ");
    expect(rotuloCategoria("DESCONHECIDA")).toBe("Documento");
    expect(
      ordenarDocumentos([
        { idDocumento: 1, categoria: "OUTRO" },
        { idDocumento: 2, categoria: "VERSO" },
        { idDocumento: 3, categoria: "FRENTE" },
        { idDocumento: 4, categoria: "VERSO" },
      ]).map((d) => d.idDocumento)
    ).toEqual([3, 2, 4, 1]);
    expect(formatarTamanho(512)).toBe("1 KB");
    expect(formatarTamanho(2.5 * 1024 * 1024)).toBe("2,5 MB");
  });
});

describe("completar cadastro: CPF para pessoa física, CNPJ para empresa", () => {
  const base = { ...profissionalInicial(null), idEspecialidade: 3 as const };

  it("documento pedido conforme o tipo de cadastro", () => {
    expect(documentoDoTipoCadastro("PESSOA_FISICA")).toBe("CPF");
    expect(documentoDoTipoCadastro("EMPRESA")).toBe("CNPJ");
    expect(documentoDoTipoCadastro(null)).toBeUndefined();
  });

  it("pessoa física: aceita CPF e recusa CNPJ", () => {
    expect(validarProfissional({ ...base, identificador: CPF_VALIDO }, "CPF").identificador).toBeUndefined();
    expect(validarProfissional({ ...base, identificador: CNPJ_VALIDO }, "CPF").identificador).toMatch(/CPF, não o CNPJ/);
    expect(validarProfissional({ ...base, identificador: "111.111.111-11" }, "CPF").identificador).toBe("CPF inválido.");
    expect(validarProfissional({ ...base, identificador: "" }, "CPF").identificador).toBe("Informe seu CPF.");
  });

  it("empresa: aceita CNPJ e recusa CPF", () => {
    expect(validarProfissional({ ...base, identificador: CNPJ_VALIDO }, "CNPJ").identificador).toBeUndefined();
    expect(validarProfissional({ ...base, identificador: CPF_VALIDO }, "CNPJ").identificador).toMatch(/CNPJ, não o CPF/);
    expect(validarProfissional({ ...base, identificador: "" }, "CNPJ").identificador).toBe("Informe o CNPJ da empresa.");
  });

  it("contas antigas (sem tipo) aceitam qualquer um dos dois", () => {
    expect(validarProfissional({ ...base, identificador: CPF_VALIDO }).identificador).toBeUndefined();
    expect(validarProfissional({ ...base, identificador: CNPJ_VALIDO }).identificador).toBeUndefined();
  });
});

describe("serviços dos documentos", () => {
  class StorageMemoria {
    private dados = new Map<string, string>();
    getItem(k: string) {
      return this.dados.get(k) ?? null;
    }
    setItem(k: string, v: string) {
      this.dados.set(k, v);
    }
    removeItem(k: string) {
      this.dados.delete(k);
    }
  }

  beforeEach(() => {
    vi.stubGlobal("window", { localStorage: new StorageMemoria(), sessionStorage: new StorageMemoria(), dispatchEvent: () => true });
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function respostaJson(corpo: unknown) {
    return new Response(JSON.stringify(corpo), { status: 200, headers: { "Content-Type": "application/json" } });
  }

  it("envio sem login: tipo, arquivos e categorias na mesma ordem, sem token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respostaJson({ idUsuario: 4, tipoCadastro: "EMPRESA", tentativasIdentidade: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    const { enviarDocumentosSemLogin } = await import("../app/services/usuario.service");
    const cartao = new File([new Uint8Array([37, 80, 68, 70, 45])], "cartao.pdf", { type: "application/pdf" });
    const contrato = new File([new Uint8Array([1])], "contrato-p1.png", { type: "image/png" });
    await enviarDocumentosSemLogin(" empresa@exemplo.com ", "Senha123", "EMPRESA", [
      { categoria: "CARTAO_CNPJ", arquivo: cartao },
      { categoria: "CONTRATO_SOCIAL", arquivo: contrato },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/backend/usuario/cadastro/comprovante-identidade");
    const corpo = init.body as FormData;
    expect(corpo.get("tipoCadastro")).toBe("EMPRESA");
    expect(corpo.get("emailUsuario")).toBe("empresa@exemplo.com");
    expect((corpo.getAll("arquivos") as File[]).map((f) => f.name)).toEqual(["cartao.pdf", "contrato-p1.png"]);
    expect(corpo.getAll("categorias")).toEqual(["CARTAO_CNPJ", "CONTRATO_SOCIAL"]);
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("Content-Type")).toBeNull();
  });

  it("documento privado é baixado como Blob com o token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([37, 80, 68, 70]), { status: 200, headers: { "Content-Type": "application/pdf" } }));
    vi.stubGlobal("fetch", fetchMock);
    const { setToken } = await import("../app/lib/api");
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    setToken(`${b64({ alg: "HS256" })}.${b64({ idUsuario: 1, exp: Math.floor(Date.now() / 1000) + 3600 })}.x`);
    const { baixarDocumentoIdentidade } = await import("../app/services/usuario.service");
    const blob = await baixarDocumentoIdentidade(7, 42);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("application/pdf");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/backend/usuario/7/documentos-identidade/42/arquivo");
    expect(new Headers(init.headers).get("Authorization")).toMatch(/^Bearer /);
  });

  it("fila do admin sempre traz a lista de documentos", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(respostaJson({ content: [{ idUsuario: 1, nomeUsuario: "A" }], last: true, totalElements: 1, number: 0, size: 20 }))
    );
    const { listarIdentidadesPendentes } = await import("../app/services/usuario.service");
    const r = await listarIdentidadesPendentes();
    expect(r.itens[0].documentos).toEqual([]);
  });
});
