import { describe, expect, it } from "vitest";
import {
  AREA_OUTRA_MAX,
  LINKEDIN_NAO_INFORMADO,
  completudePerfil,
  ehAreaOutros,
  filtrarAreas,
  nomeAreaAtuacao,
  formatarPercentual,
  linkedinDoPerfil,
  enderecoIgual,
  enderecoInicial,
  enderecoVazio,
  localizacaoPublica,
  paraRequestEndereco,
  paraRequestProfissional,
  profissionalIgual,
  profissionalInicial,
  profissionalVazio,
  validarEndereco,
  validarProfissional,
} from "../app/lib/perfil";
import { extensaoDoArquivo, TAMANHO_MAXIMO_FOTO, validarArquivoFoto } from "../app/lib/imagemPerfil";

describe("perfil profissional (PerfilUsuarioRequestDTO)", () => {
  const valido = {
    linkedin: "linkedin.com/in/ana",
    identificador: "52998224725",
    idEspecialidade: 3 as const,
    areaOutros: false,
    areaOutra: "",
    biografia: "",
  };

  it("exige área e CPF/CNPJ; LinkedIn é opcional", () => {
    expect(validarProfissional(valido)).toEqual({});
    const parcial = validarProfissional({ ...valido, identificador: "", idEspecialidade: "" });
    expect(Object.keys(parcial).sort()).toEqual(["idEspecialidade", "identificador"]);
  });

  it("rejeita link perigoso, CPF inválido e LinkedIn acima da coluna VARCHAR(80)", () => {
    expect(validarProfissional({ ...valido, linkedin: "javascript:alert(1)" }).linkedin).toBeTruthy();
    expect(validarProfissional({ ...valido, identificador: "111.111.111-11" }).identificador).toBeTruthy();
    expect(validarProfissional({ ...valido, linkedin: `linkedin.com/in/${"a".repeat(80)}` }).linkedin).toMatch(/80/);
  });

  it("biografia: opcional, até 1000 caracteres e enviada sem espaços nas pontas", () => {
    expect(validarProfissional({ ...valido, biografia: "x".repeat(1001) }).biografia).toMatch(/1000/);
    expect(paraRequestProfissional({ ...valido, biografia: "  Engenheira solar  " }, 9).biografia).toBe("Engenheira solar");
  });

  it("aceita perfil sem LinkedIn e envia o marcador exigido pelo @NotBlank do backend", () => {
    const semLinkedin = { ...valido, linkedin: "" };
    expect(validarProfissional(semLinkedin)).toEqual({});
    expect(validarProfissional({ ...semLinkedin, linkedin: "   " })).toEqual({});
    expect(paraRequestProfissional(semLinkedin, 9).linkedin).toBe(LINKEDIN_NAO_INFORMADO);
  });

  it("o marcador nunca vira link nem aparece no formulário", () => {
    expect(linkedinDoPerfil({ linkedin: LINKEDIN_NAO_INFORMADO })).toBeNull();
    expect(linkedinDoPerfil({ linkedin: "" })).toBeNull();
    expect(linkedinDoPerfil({ linkedin: "linkedin.com/in/ana" })).toBe("https://linkedin.com/in/ana");
    const perfil = { idPerfilUsuario: 1, linkedin: LINKEDIN_NAO_INFORMADO, identificador: "529.982.247-25", especialidade: { idEspecialidade: 3, nomeEspecialidade: "X" }, usuario: { idUsuario: 9, nomeUsuario: "A", emailUsuario: "a@a.com", active: true } };
    expect(profissionalInicial(perfil).linkedin).toBe("");
  });

  it("monta o request no formato da API", () => {
    expect(paraRequestProfissional(valido, 9)).toEqual({
      linkedin: "https://linkedin.com/in/ana",
      identificador: "529.982.247-25",
      idEspecialidade: 3,
      idUsuario: 9,
      biografia: "",
      areaAtuacaoOutra: null,
    });
  });

  it("detecta alterações e estado vazio", () => {
    const base = profissionalInicial(null);
    expect(profissionalVazio(base)).toBe(true);
    expect(profissionalIgual(base, { ...base })).toBe(true);
    expect(profissionalIgual({ ...valido, identificador: "529.982.247-25" }, valido)).toBe(true);
    expect(profissionalIgual(valido, { ...valido, idEspecialidade: 4 })).toBe(false);
  });
});

describe("área de atuação: busca e Outros", () => {
  const areas = [
    { idEspecialidade: 1, nomeEspecialidade: "Biotecnologia" },
    { idEspecialidade: 2, nomeEspecialidade: "Design de Produto" },
    { idEspecialidade: 3, nomeEspecialidade: "Educação" },
    { idEspecialidade: 4, nomeEspecialidade: "Marketing Digital" },
    { idEspecialidade: 5, nomeEspecialidade: "Outros" },
    { idEspecialidade: 6, nomeEspecialidade: "Tecnologia da Informação" },
  ];
  const nomes = (lista: { nomeEspecialidade: string }[]) => lista.map((a) => a.nomeEspecialidade);
  const comOutros = {
    linkedin: "",
    identificador: "52998224725",
    idEspecialidade: 5 as const,
    areaOutros: true,
    areaOutra: "Agronegócio",
    biografia: "",
  };

  it("busca sem diferenciar acentos nem maiúsculas, e deixa Outros de fora (a tela o mostra por último)", () => {
    expect(nomes(filtrarAreas(areas, ""))).toEqual(["Biotecnologia", "Design de Produto", "Educação", "Marketing Digital", "Tecnologia da Informação"]);
    expect(nomes(filtrarAreas(areas, "EDUCACAO"))).toEqual(["Educação"]);
    expect(nomes(filtrarAreas(areas, "informação"))).toEqual(["Tecnologia da Informação"]);
    expect(nomes(filtrarAreas(areas, "outros"))).toEqual([]);
    expect(nomes(filtrarAreas(areas, "agro"))).toEqual([]);
  });

  it("quem começa com o termo (no nome ou numa palavra) vem antes de quem só o contém", () => {
    expect(nomes(filtrarAreas(areas, "tec"))).toEqual(["Tecnologia da Informação", "Biotecnologia"]);
    expect(nomes(filtrarAreas(areas, "d"))).toEqual(["Design de Produto", "Marketing Digital", "Tecnologia da Informação", "Educação"]);
  });

  it("reconhece a especialidade Outros", () => {
    expect(ehAreaOutros("Outros")).toBe(true);
    expect(ehAreaOutros("  OUTROS ")).toBe(true);
    expect(ehAreaOutros("Outros serviços")).toBe(false);
    expect(ehAreaOutros(undefined)).toBe(false);
  });

  it("com Outros, a área escrita é obrigatória e tem o limite da coluna", () => {
    expect(validarProfissional(comOutros)).toEqual({});
    expect(validarProfissional({ ...comOutros, areaOutra: "   " }).areaOutra).toBe("Escreva a sua área de atuação.");
    expect(validarProfissional({ ...comOutros, areaOutra: "x".repeat(AREA_OUTRA_MAX + 1) }).areaOutra).toMatch(/120/);
    // Outra área escolhida: o texto que sobrou de "Outros" não é validado nem enviado.
    expect(validarProfissional({ ...comOutros, idEspecialidade: 2, areaOutros: false, areaOutra: "" })).toEqual({});
  });

  it("envia a área escrita só quando a escolha é Outros", () => {
    expect(paraRequestProfissional({ ...comOutros, areaOutra: "  Agronegócio " }, 9).areaAtuacaoOutra).toBe("Agronegócio");
    expect(paraRequestProfissional({ ...comOutros, idEspecialidade: 2, areaOutros: false }, 9).areaAtuacaoOutra).toBeNull();
  });

  it("detecta mudança na área escrita, mas ignora o texto quando a área não é Outros", () => {
    expect(profissionalIgual(comOutros, { ...comOutros, areaOutra: "Gastronomia" })).toBe(false);
    const design = { ...comOutros, idEspecialidade: 2 as const, areaOutros: false };
    expect(profissionalIgual(design, { ...design, areaOutra: "" })).toBe(true);
  });

  it("carrega Outros do perfil salvo e exibe a área escrita no lugar de 'Outros'", () => {
    const perfil = {
      idPerfilUsuario: 1,
      linkedin: "",
      identificador: "529.982.247-25",
      especialidade: { idEspecialidade: 5, nomeEspecialidade: "Outros" },
      areaAtuacaoOutra: "Agronegócio",
      usuario: { idUsuario: 9, nomeUsuario: "A", emailUsuario: "a@a.com", active: true },
    };
    expect(profissionalInicial(perfil)).toMatchObject({ idEspecialidade: 5, areaOutros: true, areaOutra: "Agronegócio" });
    expect(nomeAreaAtuacao(perfil)).toBe("Agronegócio");
    expect(nomeAreaAtuacao({ ...perfil, especialidade: { idEspecialidade: 2, nomeEspecialidade: "Design de Produto" }, areaAtuacaoOutra: null })).toBe(
      "Design de Produto"
    );
    expect(nomeAreaAtuacao(null)).toBeNull();
  });
});

describe("endereço (EnderecoRequestDTO)", () => {
  const ok = {
    cep: "01310-100",
    uf: "SP",
    cidade: "São Paulo",
    bairro: "Bela Vista",
    logradouro: "Av. Paulista",
    complemento: "Apto 1",
    numeroCasa: "1000",
  };

  it("valida todos os campos obrigatórios, inclusive a cidade", () => {
    expect(validarEndereco(ok)).toEqual({});
    expect(Object.keys(validarEndereco(enderecoInicial(null))).length).toBe(7);
    expect(validarEndereco({ ...ok, bairro: "x".repeat(156) }).bairro).toBeTruthy();
    expect(validarEndereco({ ...ok, cidade: "  " }).cidade).toBe("Informe a cidade.");
    expect(validarEndereco({ ...ok, cidade: "x".repeat(121) }).cidade).toMatch(/120/);
  });

  it("envia CEP só com dígitos, número como inteiro e a cidade sem espaços nas pontas", () => {
    expect(paraRequestEndereco({ ...ok, cidade: " Campinas " }, 2)).toMatchObject({
      cep: "01310100",
      numeroCasa: 1000,
      usuarioId: 2,
      cidade: "Campinas",
    });
  });

  it("compara e detecta vazio", () => {
    expect(enderecoVazio(enderecoInicial(null))).toBe(true);
    expect(enderecoIgual(ok, { ...ok, cep: "01310100" })).toBe(true);
    expect(enderecoIgual(ok, { ...ok, uf: "RJ" })).toBe(false);
    expect(enderecoIgual(ok, { ...ok, cidade: "Campinas" })).toBe(false);
  });

  it("carrega a cidade salva (e vazio nos endereços antigos, sem cidade)", () => {
    const salvo = { idEndereco: 1, cep: "13010000", uf: "SP", bairro: "Centro", logradouro: "Rua X", complemento: "1", numeroCasa: 1, usuarioId: 2 };
    expect(enderecoInicial({ ...salvo, cidade: "Campinas" }).cidade).toBe("Campinas");
    expect(enderecoInicial({ ...salvo, cidade: null }).cidade).toBe("");
    expect(enderecoInicial(salvo).cidade).toBe("");
  });

  it("localização pública: cidade e UF; sem cidade (endereço antigo), o estado", () => {
    expect(localizacaoPublica({ uf: "SP", cidade: "Campinas" })).toBe("Campinas, SP");
    expect(localizacaoPublica({ uf: "sp", cidade: " São Paulo " })).toBe("São Paulo, SP");
    expect(localizacaoPublica({ uf: "SP", cidade: null })).toBe("São Paulo, Brasil");
    expect(localizacaoPublica({ uf: "SP" })).toBe("São Paulo, Brasil");
    expect(localizacaoPublica({ uf: "XX", cidade: "Campinas" })).toBe("Campinas");
    expect(localizacaoPublica({ uf: "XX" })).toBeNull();
    expect(localizacaoPublica(null)).toBeNull();
  });
});

describe("completude do perfil", () => {
  it("usa somente os 3 itens: feitos / 3", () => {
    expect(completudePerfil({ temFoto: false, temPerfilProfissional: false, temEndereco: false }).percentual).toBe(0);
    expect(completudePerfil({ temFoto: true, temPerfilProfissional: false, temEndereco: false }).percentual).toBeCloseTo(33.333, 2);
    const dois = completudePerfil({ temFoto: true, temPerfilProfissional: true, temEndereco: false });
    expect(dois.percentual).toBeCloseTo(66.667, 2);
    expect(dois.feitos).toBe(2);
    expect(dois.total).toBe(3);
    expect(completudePerfil({ temFoto: true, temPerfilProfissional: true, temEndereco: true }).percentual).toBe(100);
  });

  it("formata em pt-BR com até 2 casas", () => {
    expect(formatarPercentual(200 / 3)).toBe("66,67%");
    expect(formatarPercentual(100 / 3)).toBe("33,33%");
    expect(formatarPercentual(100)).toBe("100%");
    expect(formatarPercentual(0)).toBe("0%");
  });
});

describe("arquivo de foto (regras do ImagemUploadUtil)", () => {
  it("aceita apenas JPG/JPEG/PNG/WEBP até 10 MB", () => {
    expect(validarArquivoFoto({ name: "eu.JPG", size: 1000, type: "image/jpeg" })).toBeNull();
    expect(validarArquivoFoto({ name: "eu.webp", size: 1000, type: "" })).toBeNull();
    expect(validarArquivoFoto({ name: "eu.gif", size: 1000, type: "image/gif" })).toMatch(/Formato/);
    expect(validarArquivoFoto({ name: "semextensao", size: 1000, type: "image/png" })).toMatch(/Formato/);
    expect(validarArquivoFoto({ name: "doc.png", size: 1000, type: "application/pdf" })).toBeTruthy();
    expect(validarArquivoFoto({ name: "g.png", size: TAMANHO_MAXIMO_FOTO + 1, type: "image/png" })).toMatch(/10 MB/);
    expect(validarArquivoFoto({ name: "v.png", size: 0, type: "image/png" })).toMatch(/vazio/);
    expect(extensaoDoArquivo("a.b.PNG")).toBe(".png");
  });
});
