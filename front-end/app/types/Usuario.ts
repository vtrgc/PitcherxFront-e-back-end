/** NivelContaResponseDTO (GET /nivel-conta e `nivelConta` do usuário). */
export interface NivelConta {
  idNivelConta: number;
  /** INICIANTE | EXPLORADOR | PROFISSIONAL | ESPECIALISTA | REFERENCIA | ELITE */
  nome: string;
  descricao: string | null;
  ordem: number | null;
}

/** Status da análise do comprovante de identidade. */
export type StatusIdentidade = "PENDENTE" | "APROVADA" | "REPROVADA";

/** UsuarioResponseDTO. */
export interface Usuario {
  idUsuario: number;
  nomeUsuario: string;
  emailUsuario: string;
  telefoneUsuario: string | null;
  urlImagemUsuario: string | null;
  urlVideoUsuario?: string | null;
  /** Imagem do comprovante enviado (POST /usuario/{id}/comprovante-identidade). */
  urlComprovanteIdentidade?: string | null;
  statusAnaliseIdentidade?: StatusIdentidade | string | null;
  tentativasIdentidade?: number | null;
  active: boolean;
  roles: string[];
  nivelConta?: NivelConta | null;
  /** PESSOA_FISICA | EMPRESA (null nas contas anteriores à escolha). */
  tipoCadastro?: string | null;
}

/** DocumentoIdentidadeDTO (o conteúdo vem de GET /usuario/{id}/documentos-identidade/{idDocumento}/arquivo). */
export interface DocumentoIdentidade {
  idDocumento: number;
  /** FRENTE | VERSO | DOCUMENTO_COMPLETO | CARTAO_CNPJ | CONTRATO_SOCIAL | OUTRO */
  categoria: string;
  nomeOriginal: string | null;
  tipoConteudo: string;
  tamanhoBytes: number;
  dataEnvio: string | null;
}

/** IdentidadePendenteDTO: item da fila de análise (admin), com os documentos do envio atual. */
export interface IdentidadePendente {
  idUsuario: number;
  nomeUsuario: string;
  emailUsuario: string;
  urlImagemUsuario: string | null;
  /** Só nas contas que enviaram a foto antes dos documentos. */
  urlComprovanteIdentidade?: string | null;
  statusAnaliseIdentidade?: StatusIdentidade | string | null;
  tentativasIdentidade?: number | null;
  active: boolean;
  roles: string[];
  nivelConta?: NivelConta | null;
  tipoCadastro?: string | null;
  documentos: DocumentoIdentidade[];
}
