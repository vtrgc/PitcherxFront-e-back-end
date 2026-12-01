/**
 * Verificação de identidade por documentos (cadastro em etapas).
 *
 * Antes de qualquer arquivo, a pessoa escolhe o tipo de cadastro:
 *  - Pessoa física: documento de identificação (RG ou CNH) — foto da frente, foto do verso e/ou
 *    o documento completo (PDF ou foto). Precisa da frente ou do documento completo.
 *  - Empresa: cartão CNPJ, contrato social e outros documentos oficiais. Precisa de ao menos um.
 * Um envio leva vários arquivos de uma vez (até 10, JPG/PNG/WEBP/PDF, 10 MB cada). As mesmas
 * regras são conferidas no backend (CategoriaDocumentoIdentidade.validarConjunto).
 */

export type TipoCadastro = "PESSOA_FISICA" | "EMPRESA";

export type CategoriaDocumento = "FRENTE" | "VERSO" | "DOCUMENTO_COMPLETO" | "CARTAO_CNPJ" | "CONTRATO_SOCIAL" | "OUTRO";

export const TIPOS_CADASTRO: readonly TipoCadastro[] = ["PESSOA_FISICA", "EMPRESA"];

export const ROTULO_TIPO_CADASTRO: Record<TipoCadastro, string> = {
  PESSOA_FISICA: "Pessoa física",
  EMPRESA: "Empresa",
};

export const ROTULO_CATEGORIA: Record<CategoriaDocumento, string> = {
  FRENTE: "Frente do documento",
  VERSO: "Verso do documento",
  DOCUMENTO_COMPLETO: "Documento completo",
  CARTAO_CNPJ: "Cartão CNPJ",
  CONTRATO_SOCIAL: "Contrato social",
  OUTRO: "Outro documento",
};

export const MAXIMO_ARQUIVOS = 10;
export const TAMANHO_MAXIMO_DOCUMENTO = 10 * 1024 * 1024;

const EXTENSOES_IMAGEM = [".jpg", ".jpeg", ".png", ".webp"];
const EXTENSOES_PDF = [".pdf"];
const MIME_IMAGEM = ["image/jpeg", "image/png", "image/webp"];

export const ACCEPT_IMAGEM = [...EXTENSOES_IMAGEM, ...MIME_IMAGEM].join(",");
export const ACCEPT_IMAGEM_OU_PDF = [...EXTENSOES_IMAGEM, ...EXTENSOES_PDF, ...MIME_IMAGEM, "application/pdf"].join(",");

/** Um espaço de envio na tela (uma categoria de documento). */
export interface EspacoDocumento {
  categoria: CategoriaDocumento;
  titulo: string;
  descricao: string;
  /** Aceita vários arquivos (ex.: páginas do contrato social). */
  multiplo: boolean;
  /** Aceita PDF além de fotos. */
  aceitaPdf: boolean;
}

export const ESPACOS_POR_TIPO: Record<TipoCadastro, EspacoDocumento[]> = {
  PESSOA_FISICA: [
    {
      categoria: "FRENTE",
      titulo: "Frente do documento",
      descricao: "Foto do lado com a sua foto e o seu nome.",
      multiplo: false,
      aceitaPdf: false,
    },
    {
      categoria: "VERSO",
      titulo: "Verso do documento",
      descricao: "Obrigatório para o RG. Na CNH, envie se tiver informações no verso.",
      multiplo: false,
      aceitaPdf: false,
    },
    {
      categoria: "DOCUMENTO_COMPLETO",
      titulo: "Documento completo",
      descricao: "PDF do documento (como a CNH digital) ou foto dele aberto. Pode substituir a frente e o verso.",
      multiplo: true,
      aceitaPdf: true,
    },
    {
      categoria: "OUTRO",
      titulo: "Outros arquivos",
      descricao: "Opcional. Algo que ajude na análise, como uma página adicional do documento.",
      multiplo: true,
      aceitaPdf: true,
    },
  ],
  EMPRESA: [
    {
      categoria: "CARTAO_CNPJ",
      titulo: "Cartão CNPJ",
      descricao: "Comprovante de inscrição e situação cadastral emitido pela Receita Federal.",
      multiplo: true,
      aceitaPdf: true,
    },
    {
      categoria: "CONTRATO_SOCIAL",
      titulo: "Contrato social",
      descricao: "Ou estatuto, requerimento de empresário ou certificado MEI. Pode enviar várias páginas.",
      multiplo: true,
      aceitaPdf: true,
    },
    {
      categoria: "OUTRO",
      titulo: "Outros documentos oficiais",
      descricao: "Opcional. Alterações contratuais, procuração ou documento do responsável legal.",
      multiplo: true,
      aceitaPdf: true,
    },
  ],
};

/** Orientação mostrada acima dos espaços de envio. */
export const ORIENTACAO_POR_TIPO: Record<TipoCadastro, string> = {
  PESSOA_FISICA: "Envie a frente e o verso do seu RG ou CNH, ou o documento completo em PDF.",
  EMPRESA: "Envie documentos que comprovem a existência da empresa: o cartão CNPJ, o contrato social ou outros documentos oficiais.",
};

/** Arquivo escolhido para um espaço. */
export interface ItemDocumento {
  categoria: CategoriaDocumento;
  arquivo: File;
}

function extensao(nome: string): string {
  const i = nome.lastIndexOf(".");
  return i >= 0 ? nome.slice(i).toLowerCase() : "";
}

export function ehPdf(arquivo: { name?: string; type?: string; tipoConteudo?: string; nomeOriginal?: string | null }): boolean {
  const tipo = arquivo.type || arquivo.tipoConteudo || "";
  if (tipo) return tipo === "application/pdf";
  return extensao(arquivo.name || arquivo.nomeOriginal || "") === ".pdf";
}

/** Valida um arquivo para um espaço (formato e tamanho). Retorna a mensagem de erro ou null. */
export function validarArquivoDocumento(arquivo: { name: string; size: number; type: string }, aceitaPdf: boolean): string | null {
  const ext = extensao(arquivo.name);
  const aceitas = aceitaPdf ? [...EXTENSOES_IMAGEM, ...EXTENSOES_PDF] : EXTENSOES_IMAGEM;
  if (!aceitas.includes(ext)) {
    return aceitaPdf
      ? `"${arquivo.name}" não é aceito. Envie JPG, PNG, WEBP ou PDF.`
      : `"${arquivo.name}" não é aceito aqui. Envie uma foto (JPG, PNG ou WEBP); o PDF vai em "Documento completo".`;
  }
  if (arquivo.size <= 0) return `"${arquivo.name}" está vazio.`;
  if (arquivo.size > TAMANHO_MAXIMO_DOCUMENTO) return `"${arquivo.name}" passa de 10 MB.`;
  return null;
}

/** Regras do conjunto (as mesmas do backend). Retorna a mensagem de erro ou null. */
export function validarEnvioDocumentos(tipo: TipoCadastro | null, itens: readonly Pick<ItemDocumento, "categoria">[]): string | null {
  if (!tipo) return "Escolha se o cadastro é de pessoa física ou de empresa.";
  if (itens.length === 0) {
    return tipo === "EMPRESA" ? "Envie ao menos um documento da empresa." : "Envie a frente do documento ou o documento completo.";
  }
  if (itens.length > MAXIMO_ARQUIVOS) return `Envie no máximo ${MAXIMO_ARQUIVOS} arquivos de uma vez.`;
  const permitidas = new Set(ESPACOS_POR_TIPO[tipo].map((e) => e.categoria));
  if (itens.some((i) => !permitidas.has(i.categoria))) return "Há arquivos em uma categoria que não vale para este tipo de cadastro.";
  if (tipo === "PESSOA_FISICA" && !itens.some((i) => i.categoria === "FRENTE" || i.categoria === "DOCUMENTO_COMPLETO")) {
    return "Envie a foto da frente do documento ou o documento completo em PDF.";
  }
  return null;
}

/** Documento pedido no perfil (completar cadastro) conforme o tipo: CPF, CNPJ ou qualquer um (contas antigas). */
export function documentoDoTipoCadastro(tipo: string | null | undefined): "CPF" | "CNPJ" | undefined {
  if (tipo === "EMPRESA") return "CNPJ";
  if (tipo === "PESSOA_FISICA") return "CPF";
  return undefined;
}

export function rotuloTipoCadastro(tipo: string | null | undefined): string | null {
  return tipo === "PESSOA_FISICA" || tipo === "EMPRESA" ? ROTULO_TIPO_CADASTRO[tipo] : null;
}

const ORDEM_CATEGORIAS: readonly string[] = ["FRENTE", "VERSO", "DOCUMENTO_COMPLETO", "CARTAO_CNPJ", "CONTRATO_SOCIAL", "OUTRO"];

/** Ordem de leitura para a análise: frente, verso, documento completo... (e, dentro de cada um, a de envio). */
export function ordenarDocumentos<T extends { categoria: string; idDocumento: number }>(documentos: readonly T[]): T[] {
  const posicao = (c: string) => {
    const i = ORDEM_CATEGORIAS.indexOf(c);
    return i < 0 ? ORDEM_CATEGORIAS.length : i;
  };
  return [...documentos].sort((a, b) => posicao(a.categoria) - posicao(b.categoria) || a.idDocumento - b.idDocumento);
}

export function rotuloCategoria(categoria: string): string {
  return ROTULO_CATEGORIA[categoria as CategoriaDocumento] ?? "Documento";
}

/** "820 KB", "2,4 MB". */
export function formatarTamanho(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}
