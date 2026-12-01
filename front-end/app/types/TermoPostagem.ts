
export interface TermoPostagemRequest {
  tituloTermoPostagem: string;
  descricaoTermoPostagem: string;
}

export interface TermoPostagem {
  idTermoPostagem: number;
  tituloTermoPostagem: string;
  descricaoTermoPostagem: string;
}

/** AceiteTermosPostagemDTO: situação do aceite dos termos de postagem do usuário logado. */
export interface AceiteTermosPostagem {
  /** true: precisa aceitar os termos antes de publicar (há termos e ainda não aceitou). */
  aceiteNecessario: boolean;
  dataAceite: string | null;
}
