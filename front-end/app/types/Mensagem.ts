/** Tipos do MensagemController (`/mensagem`). Datas chegam em ISO com fuso (Instant). */

/** SituacaoConexaoMensagem do backend: se as duas pessoas podem trocar mensagens. */
export type SituacaoConversa =
  | "CONECTADOS"
  | "PENDENTE_ENVIADA"
  | "PENDENTE_RECEBIDA"
  | "RECUSADA"
  | "SEM_CONEXAO"
  | "CONTA_INDISPONIVEL"
  | "MESMO_USUARIO";

/**
 * ParticipanteConversaDTO — a outra pessoa da conversa. A presença (online / visto por último)
 * só vem para quem tem conexão aceita.
 */
export interface ParticipanteConversa {
  idUsuario: number;
  nomeUsuario: string;
  urlImagemUsuario: string | null;
  online?: boolean;
  ultimoAcesso?: string | null;
}

/** RespostaMensagemDTO — a mensagem citada dentro de uma resposta. */
export interface RespostaMensagem {
  idMensagem: number;
  remetenteId: number;
  /** null quando a mensagem citada foi apagada. */
  conteudo: string | null;
  temImagem: boolean;
  excluida: boolean;
  minha: boolean;
}

/** ReacaoMensagemDTO — uma reação por participante. */
export interface ReacaoMensagem {
  emoji: string;
  usuarioId: number;
  minha: boolean;
}

/** MensagemResponseDTO. `conteudo` é null quando a mensagem foi apagada (em fotos, é a legenda). */
export interface Mensagem {
  idMensagem: number;
  conversaId: number;
  remetenteId: number;
  conteudo: string | null;
  dataEnvio: string;
  lida: boolean;
  dataLeitura: string | null;
  dataEdicao: string | null;
  excluida: boolean;
  minha: boolean;
  /** Chegou ao aparelho do destinatário (segundo tique). */
  dataEntrega?: string | null;
  /** Foto enviada na conversa. */
  urlImagem?: string | null;
  resposta?: RespostaMensagem | null;
  reacoes?: ReacaoMensagem[];
}

/** ConversaResponseDTO. */
export interface Conversa {
  idConversa: number;
  participante: ParticipanteConversa;
  ultimaMensagem: Mensagem | null;
  naoLidas: number;
  podeEnviar: boolean;
  situacao: SituacaoConversa;
  motivoBloqueio: string | null;
  dataUltimaMensagem: string | null;
  /** A outra pessoa está digitando agora. */
  digitando?: boolean;
}

/** HistoricoMensagensDTO. `cursor` vai no parâmetro `desde` da próxima atualização. */
export interface HistoricoMensagens {
  mensagens: Mensagem[];
  temMais: boolean;
  cursor: string;
  /** A outra pessoa, com a presença atualizada. */
  participante?: ParticipanteConversa | null;
  digitando?: boolean;
}

/** PermissaoMensagemDTO. */
export interface PermissaoMensagem {
  usuario: ParticipanteConversa;
  podeEnviar: boolean;
  situacao: SituacaoConversa;
  motivo: string | null;
  conversaId: number | null;
}

/** ContatoMensagemDTO — seguidores e pessoas seguidas com conexão aceita. */
export interface ContatoMensagem {
  idUsuario: number;
  nomeUsuario: string;
  urlImagemUsuario: string | null;
  segueVoce: boolean;
  voceSegue: boolean;
  online: boolean;
  ultimoAcesso: string | null;
  conversaId: number | null;
}

/**
 * Mensagem na tela: as do servidor e as que ainda estão sendo enviadas (otimistas), que
 * só existem neste navegador até a API confirmar.
 */
export interface MensagemNaTela extends Mensagem {
  /** Chave do envio (também identifica a mensagem otimista). */
  chaveCliente?: string;
  estadoEnvio?: "enviando" | "falhou";
  erroEnvio?: string;
  /** Foto escolhida, ainda não confirmada (arquivo para reenviar + prévia local). */
  arquivoPendente?: File;
  previaLocal?: string;
}

/** Os "tiques" de uma mensagem minha. */
export type StatusEntrega = "enviando" | "falhou" | "enviada" | "entregue" | "lida";
