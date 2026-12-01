/**
 * Regras dos dados de perfil que o backend REALMENTE armazena.
 *
 *  - Perfil profissional (`PerfilUsuarioRequestDTO`): identificador (CPF/CNPJ) e
 *    idEspecialidade são obrigatórios. O LinkedIn é OPCIONAL na interface, mas o DTO exige
 *    `linkedin` não vazio (@NotBlank): quando a pessoa não informa, o front envia o marcador
 *    `LINKEDIN_NAO_INFORMADO` e o trata como "sem LinkedIn" ao ler (ver `linkedinDoPerfil`).
 *    Colunas: `linkedin VARCHAR(80)`, `identificador VARCHAR(18)`.
 *  - Endereço (`EnderecoRequestDTO`): cep (≤ 8), uf (2), bairro, logradouro, complemento
 *    e numeroCasa obrigatórios. Colunas originais: bairro/logradouro VARCHAR(155).
 *
 * Bio, "sobre mim", banner, cargo, empresa, formação, competências, interesses e nome de
 * usuário NÃO existem no backend e por isso não são oferecidos na interface.
 */

import { linkExternoSeguro } from "./image";
import { cnpjValido, cpfValido, documentoValido, formatarDocumento, somenteDigitos } from "./validacao";
import { Endereco, EnderecoRequest, UFS } from "../types/Endereco";
import { PerfilUsuario, PerfilUsuarioRequest } from "../types/PerfilUsuario";

export const LINKEDIN_MAX = 80;

/**
 * Valor gravado no campo `linkedin` quando a pessoa não informa o LinkedIn. O backend exige
 * o campo preenchido; este marcador nunca é exibido nem vira link.
 */
export const LINKEDIN_NAO_INFORMADO = "nao-informado";

/** O valor guardado é um LinkedIn de verdade (não vazio e não o marcador)? */
export function linkedinInformado(valor?: string | null): boolean {
  const v = (valor ?? "").trim();
  return !!v && v.toLowerCase() !== LINKEDIN_NAO_INFORMADO;
}

/** Link seguro do LinkedIn de um perfil, ou null quando não informado. */
export function linkedinDoPerfil(perfil: Pick<PerfilUsuario, "linkedin"> | null | undefined): string | null {
  return linkedinInformado(perfil?.linkedin) ? linkExternoSeguro(perfil!.linkedin) : null;
}
export const TEXTO_ENDERECO_MAX = 155;

// ---------------------------------------------------------------------------
// Perfil profissional
// ---------------------------------------------------------------------------

export interface CamposProfissionalValor {
  linkedin: string;
  identificador: string;
  idEspecialidade: number | "";
  /** A área escolhida é "Outros": a pessoa escreve a própria área em `areaOutra`. */
  areaOutros: boolean;
  areaOutra: string;
  biografia: string;
}

export const BIOGRAFIA_MAX = 1000;
/** Mesmo limite do nome de uma especialidade (coluna area_atuacao_outra VARCHAR(120)). */
export const AREA_OUTRA_MAX = 120;

export type ErrosProfissional = Partial<Record<keyof CamposProfissionalValor, string>>;

// ---------------------------------------------------------------------------
// Área de atuação: busca e "Outros"
// ---------------------------------------------------------------------------

/** A especialidade "Outros" (cadastrada pela migration V50): a pessoa escreve a própria área. */
export function ehAreaOutros(nomeEspecialidade: string | null | undefined): boolean {
  return (nomeEspecialidade ?? "").trim().toLowerCase() === "outros";
}

/** Nome da área para exibir: o que a pessoa escreveu (em "Outros") ou o da especialidade. */
export function nomeAreaAtuacao(
  perfil: Pick<PerfilUsuario, "especialidade" | "areaAtuacaoOutra"> | null | undefined
): string | null {
  return perfil?.areaAtuacaoOutra?.trim() || perfil?.especialidade?.nomeEspecialidade || null;
}

/** Minúsculas e sem acentos, para a busca não depender de "ç", "ã", "é"... */
export function normalizarBusca(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Áreas que combinam com o termo (sem a "Outros", que a tela mostra sempre por último). As que
 * começam pelo termo vêm antes das que só o contêm; dentro de cada grupo, em ordem alfabética.
 */
export function filtrarAreas<T extends { nomeEspecialidade: string }>(areas: readonly T[], termo: string): T[] {
  const t = normalizarBusca(termo);
  const ordenar = (a: T, b: T) => a.nomeEspecialidade.localeCompare(b.nomeEspecialidade, "pt-BR");
  const candidatas = areas.filter((a) => !ehAreaOutros(a.nomeEspecialidade));
  if (!t) return [...candidatas].sort(ordenar);
  const comeca: T[] = [];
  const contem: T[] = [];
  for (const a of candidatas) {
    const nome = normalizarBusca(a.nomeEspecialidade);
    if (nome.startsWith(t) || nome.split(/\s+/).some((p) => p.startsWith(t))) comeca.push(a);
    else if (nome.includes(t)) contem.push(a);
  }
  return [...comeca.sort(ordenar), ...contem.sort(ordenar)];
}

export function profissionalInicial(perfil: PerfilUsuario | null): CamposProfissionalValor {
  return {
    linkedin: linkedinInformado(perfil?.linkedin) ? perfil!.linkedin : "",
    identificador: perfil?.identificador ?? "",
    idEspecialidade: perfil?.especialidade?.idEspecialidade ?? "",
    areaOutros: ehAreaOutros(perfil?.especialidade?.nomeEspecialidade),
    areaOutra: perfil?.areaAtuacaoOutra ?? "",
    biografia: perfil?.biografia ?? "",
  };
}

export function profissionalVazio(v: CamposProfissionalValor): boolean {
  return !v.linkedin.trim() && !v.identificador.trim() && !v.idEspecialidade && !v.areaOutra.trim() && !v.biografia.trim();
}

export function profissionalIgual(a: CamposProfissionalValor, b: CamposProfissionalValor): boolean {
  const outra = (v: CamposProfissionalValor) => (v.areaOutros ? v.areaOutra.trim() : "");
  return (
    a.linkedin.trim() === b.linkedin.trim() &&
    somenteDigitos(a.identificador) === somenteDigitos(b.identificador) &&
    Number(a.idEspecialidade || 0) === Number(b.idEspecialidade || 0) &&
    outra(a) === outra(b) &&
    a.biografia.trim() === b.biografia.trim()
  );
}

/**
 * @param documento exigido pelo tipo de cadastro: "CPF" (pessoa física), "CNPJ" (empresa) ou
 *                  qualquer um dos dois (contas anteriores à escolha do tipo).
 */
export function validarProfissional(v: CamposProfissionalValor, documento?: "CPF" | "CNPJ"): ErrosProfissional {
  const erros: ErrosProfissional = {};
  const link = linkExternoSeguro(v.linkedin);
  if (!v.idEspecialidade) erros.idEspecialidade = "Selecione sua área de atuação.";
  else if (v.areaOutros) {
    if (!v.areaOutra.trim()) erros.areaOutra = "Escreva a sua área de atuação.";
    else if (v.areaOutra.trim().length > AREA_OUTRA_MAX) erros.areaOutra = `Use no máximo ${AREA_OUTRA_MAX} caracteres.`;
  }
  // LinkedIn é opcional: só é validado quando preenchido.
  if (!v.linkedin.trim()) {
    /* sem LinkedIn: permitido */
  } else if (!link) erros.linkedin = "Informe um link válido (https://...).";
  else if (link.length > LINKEDIN_MAX) erros.linkedin = `O link pode ter no máximo ${LINKEDIN_MAX} caracteres.`;
  const digitos = somenteDigitos(v.identificador);
  if (documento === "CPF") {
    if (!digitos) erros.identificador = "Informe seu CPF.";
    else if (digitos.length !== 11 || !cpfValido(digitos)) erros.identificador = digitos.length === 14 ? "Contas de pessoa física informam o CPF, não o CNPJ." : "CPF inválido.";
  } else if (documento === "CNPJ") {
    if (!digitos) erros.identificador = "Informe o CNPJ da empresa.";
    else if (digitos.length !== 14 || !cnpjValido(digitos)) erros.identificador = digitos.length === 11 ? "Contas de empresa informam o CNPJ, não o CPF." : "CNPJ inválido.";
  } else if (!v.identificador.trim()) erros.identificador = "Informe seu CPF ou CNPJ.";
  else if (!documentoValido(v.identificador)) erros.identificador = "CPF ou CNPJ inválido.";
  if (v.biografia.length > BIOGRAFIA_MAX) erros.biografia = `Use no máximo ${BIOGRAFIA_MAX} caracteres.`;
  return erros;
}

export function paraRequestProfissional(v: CamposProfissionalValor, idUsuario: number): PerfilUsuarioRequest {
  return {
    linkedin: v.linkedin.trim() ? linkExternoSeguro(v.linkedin)! : LINKEDIN_NAO_INFORMADO,
    identificador: formatarDocumento(v.identificador),
    idEspecialidade: Number(v.idEspecialidade),
    idUsuario,
    biografia: v.biografia.trim(),
    areaAtuacaoOutra: v.areaOutros ? v.areaOutra.trim() : null,
  };
}

// ---------------------------------------------------------------------------
// Endereço / localização
// ---------------------------------------------------------------------------

export interface CamposEnderecoValor {
  cep: string;
  uf: string;
  cidade: string;
  bairro: string;
  logradouro: string;
  complemento: string;
  numeroCasa: string;
}

/** Coluna endereco.cidade VARCHAR(120) (migration V51). */
export const CIDADE_MAX = 120;

export type ErrosEndereco = Partial<Record<keyof CamposEnderecoValor, string>>;

export function enderecoInicial(endereco: Endereco | null): CamposEnderecoValor {
  return {
    cep: endereco?.cep ?? "",
    uf: endereco?.uf ?? "",
    cidade: endereco?.cidade ?? "",
    bairro: endereco?.bairro ?? "",
    logradouro: endereco?.logradouro ?? "",
    complemento: endereco?.complemento ?? "",
    numeroCasa: endereco?.numeroCasa != null ? String(endereco.numeroCasa) : "",
  };
}

export function enderecoVazio(v: CamposEnderecoValor): boolean {
  return Object.values(v).every((x) => !String(x).trim());
}

export function enderecoIgual(a: CamposEnderecoValor, b: CamposEnderecoValor): boolean {
  return (
    somenteDigitos(a.cep) === somenteDigitos(b.cep) &&
    a.uf === b.uf &&
    a.cidade.trim() === b.cidade.trim() &&
    a.bairro.trim() === b.bairro.trim() &&
    a.logradouro.trim() === b.logradouro.trim() &&
    a.complemento.trim() === b.complemento.trim() &&
    a.numeroCasa.trim() === b.numeroCasa.trim()
  );
}

export function validarEndereco(c: CamposEnderecoValor): ErrosEndereco {
  const erros: ErrosEndereco = {};
  if (somenteDigitos(c.cep).length !== 8) erros.cep = "CEP deve ter 8 dígitos.";
  if (!UFS.includes(c.uf as (typeof UFS)[number])) erros.uf = "Selecione o estado.";
  if (!c.cidade.trim()) erros.cidade = "Informe a cidade.";
  else if (c.cidade.trim().length > CIDADE_MAX) erros.cidade = `Máximo de ${CIDADE_MAX} caracteres.`;
  if (!c.logradouro.trim()) erros.logradouro = "Informe o logradouro.";
  else if (c.logradouro.trim().length > TEXTO_ENDERECO_MAX) erros.logradouro = `Máximo de ${TEXTO_ENDERECO_MAX} caracteres.`;
  if (!c.numeroCasa.trim() || !/^\d{1,9}$/.test(c.numeroCasa.trim())) erros.numeroCasa = "Informe o número.";
  if (!c.bairro.trim()) erros.bairro = "Informe o bairro.";
  else if (c.bairro.trim().length > TEXTO_ENDERECO_MAX) erros.bairro = `Máximo de ${TEXTO_ENDERECO_MAX} caracteres.`;
  if (!c.complemento.trim()) erros.complemento = "Informe o complemento (ex.: casa, apto 12).";
  return erros;
}

export function paraRequestEndereco(c: CamposEnderecoValor, usuarioId: number): EnderecoRequest {
  return {
    cep: somenteDigitos(c.cep),
    uf: c.uf,
    cidade: c.cidade.trim(),
    bairro: c.bairro.trim(),
    logradouro: c.logradouro.trim(),
    complemento: c.complemento.trim(),
    numeroCasa: Number(c.numeroCasa),
    usuarioId,
  };
}

export const NOME_UF: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará",
  DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso",
  MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná",
  PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo",
  SE: "Sergipe", TO: "Tocantins",
};

/**
 * Localização pública: a cidade e a sigla do estado ("Campinas, SP"). O endereço completo nunca
 * é exibido no perfil. Endereços salvos antes da cidade existir mostram só o estado.
 */
export function localizacaoPublica(endereco: Pick<Endereco, "uf" | "cidade"> | null | undefined): string | null {
  const uf = endereco?.uf?.toUpperCase() ?? "";
  const estadoValido = !!NOME_UF[uf];
  const cidade = endereco?.cidade?.trim();
  if (cidade) return estadoValido ? `${cidade}, ${uf}` : cidade;
  return estadoValido ? `${NOME_UF[uf]}, Brasil` : null;
}

// ---------------------------------------------------------------------------
// Completude do perfil (somente com dados reais da API)
// ---------------------------------------------------------------------------

export interface ItemCompletude {
  chave: "foto" | "profissional" | "localizacao";
  rotulo: string;
  feito: boolean;
}

export function completudePerfil(dados: {
  temFoto: boolean;
  temPerfilProfissional: boolean;
  temEndereco: boolean;
}): { itens: ItemCompletude[]; feitos: number; total: number; percentual: number } {
  const itens: ItemCompletude[] = [
    { chave: "foto", rotulo: "Foto de perfil", feito: dados.temFoto },
    { chave: "profissional", rotulo: "Informações profissionais", feito: dados.temPerfilProfissional },
    { chave: "localizacao", rotulo: "Localização", feito: dados.temEndereco },
  ];
  // Somente os itens listados contam: 0/3 = 0%, 1/3 ≈ 33,33%, 2/3 ≈ 66,67%, 3/3 = 100%.
  const feitos = itens.filter((i) => i.feito).length;
  const percentual = itens.length ? (feitos / itens.length) * 100 : 0;
  return { itens, feitos, total: itens.length, percentual };
}

/** Percentual para exibição em pt-BR, com até 2 casas decimais (ex.: "66,67%", "100%"). */
export function formatarPercentual(valor: number, casas = 2): string {
  const seguro = Number.isFinite(valor) ? valor : 0;
  return `${seguro.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas })}%`;
}
