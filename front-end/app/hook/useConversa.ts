"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, NetworkError, mensagemErro } from "../lib/api";
import { gerarChaveCliente, mesclarMensagens } from "../lib/mensagens";
import {
  apagarMensagem,
  avisarDigitando,
  buscarMensagens,
  editarMensagem,
  enviarImagemMensagem,
  enviarMensagem,
  marcarConversaComoLida,
  reagirMensagem,
} from "../services/mensagem.service";
import { Mensagem, MensagemNaTela, ParticipanteConversa, ReacaoMensagem, RespostaMensagem } from "../types/Mensagem";
import { useAtualizacaoPeriodica } from "./useAtualizacaoPeriodica";

/** Intervalo da atualização da conversa aberta (só busca o que mudou + presença). */
const INTERVALO_CONVERSA_MS = 2_000;
/** Entre um aviso de "digitando" e o próximo (o servidor mantém o aviso por ~6 s). */
const INTERVALO_DIGITANDO_MS = 2_500;

interface Opcoes {
  /** null = conversa nova (ainda sem mensagens): o primeiro envio cria a conversa. */
  conversaId: number | null;
  destinatarioId: number | null;
  idUsuario: number | null;
  /** Chamado depois de marcar mensagens como lidas (atualiza contadores). */
  aoLer?: (conversaId: number) => void;
  /** Chamado quando um envio é confirmado (com o id da conversa, que pode ser nova). */
  aoEnviar?: (mensagem: Mensagem) => void;
  /** O servidor recusou um envio por falta de conexão: a tela recarrega a situação. */
  aoBloquear?: () => void;
  /** Algo mudou na conversa (mensagem nova, editada, apagada): a lista atualiza a prévia. */
  aoMudar?: () => void;
}

/** Resumo local da mensagem citada (o servidor devolve o mesmo formato ao confirmar). */
export function resumoParaResposta(m: MensagemNaTela): RespostaMensagem {
  const texto = m.excluida ? null : m.conteudo ?? "";
  return {
    idMensagem: m.idMensagem,
    remetenteId: m.remetenteId,
    conteudo: texto && texto.length > 160 ? `${texto.slice(0, 159).trimEnd()}…` : texto,
    temImagem: !!(m.urlImagem || m.previaLocal),
    excluida: m.excluida,
    minha: m.minha,
  };
}

export function useConversa({ conversaId, destinatarioId, idUsuario, aoLer, aoEnviar, aoBloquear, aoMudar }: Opcoes) {
  const [mensagens, setMensagens] = useState<MensagemNaTela[]>([]);
  const [carregando, setCarregando] = useState(!!conversaId);
  const [erro, setErro] = useState("");
  const [semConexao, setSemConexao] = useState(false);
  const [temMais, setTemMais] = useState(false);
  const [carregandoAnteriores, setCarregandoAnteriores] = useState(false);
  /** Presença atualizada da outra pessoa (vem junto de cada atualização). */
  const [presenca, setPresenca] = useState<ParticipanteConversa | null>(null);
  const [digitando, setDigitando] = useState(false);
  /** Primeira mensagem recebida não lida quando a conversa abriu (separador "não lidas"). */
  const [primeiraNaoLidaId, setPrimeiraNaoLidaId] = useState<number | null>(null);
  const [naoLidasAoAbrir, setNaoLidasAoAbrir] = useState(0);
  const cursorRef = useRef<string>("");
  const conversaRef = useRef(conversaId);
  const callbacks = useRef({ aoLer, aoEnviar, aoBloquear, aoMudar });
  useEffect(() => {
    callbacks.current = { aoLer, aoEnviar, aoBloquear, aoMudar };
  }, [aoLer, aoEnviar, aoBloquear, aoMudar]);
  // Espelho do estado para saber, fora do setState, se uma atualização trouxe novidade.
  const mensagensRef = useRef<MensagemNaTela[]>([]);
  useEffect(() => {
    mensagensRef.current = mensagens;
  }, [mensagens]);

  // Prévias locais de fotos (blob:) são liberadas ao sair da conversa.
  useEffect(
    () => () => {
      for (const m of mensagensRef.current) if (m.previaLocal) URL.revokeObjectURL(m.previaLocal);
    },
    []
  );

  /** Marca como lidas as recebidas (só com a aba visível: quem não está vendo não leu). */
  const lerSePreciso = useCallback(async (lista: Mensagem[], id: number) => {
    if (document.visibilityState !== "visible") return;
    if (!lista.some((m) => !m.minha && !m.lida && !m.excluida)) return;
    try {
      await marcarConversaComoLida(id);
      callbacks.current.aoLer?.(id);
    } catch {
      /* tenta de novo na próxima atualização */
    }
  }, []);

  // Carga inicial. Quem usa o hook recria o componente (key) ao trocar de conversa, então o
  // estado já começa limpo.
  useEffect(() => {
    conversaRef.current = conversaId;
    if (!conversaId) return;
    const controle = new AbortController();
    buscarMensagens(conversaId, { signal: controle.signal })
      .then((r) => {
        if (conversaRef.current !== conversaId) return;
        setMensagens(r.mensagens);
        setTemMais(r.temMais);
        setPresenca(r.participante ?? null);
        setDigitando(!!r.digitando);
        const naoLidas = r.mensagens.filter((m) => !m.minha && !m.lida && !m.excluida);
        setPrimeiraNaoLidaId(naoLidas[0]?.idMensagem ?? null);
        setNaoLidasAoAbrir(naoLidas.length);
        cursorRef.current = r.cursor;
        lerSePreciso(r.mensagens, conversaId);
      })
      .catch((e) => {
        if (controle.signal.aborted) return;
        setErro(mensagemErro(e, "Não foi possível carregar a conversa."));
      })
      .finally(() => {
        if (!controle.signal.aborted) setCarregando(false);
      });
    return () => controle.abort();
  }, [conversaId, lerSePreciso]);

  // Atualização automática: só o que mudou desde o último cursor, mais a presença.
  const atualizar = useCallback(async () => {
    const id = conversaRef.current;
    if (!id || !cursorRef.current) return;
    try {
      const r = await buscarMensagens(id, { desde: cursorRef.current });
      if (conversaRef.current !== id) return;
      setSemConexao(false);
      if (r.participante) setPresenca(r.participante);
      setDigitando(!!r.digitando);
      if (r.temMais) {
        // Mudou mais do que cabe numa resposta: recarrega o trecho mais recente.
        const completo = await buscarMensagens(id);
        setMensagens((atuais) => mesclarMensagens(atuais.filter((m) => m.estadoEnvio), completo.mensagens));
        cursorRef.current = completo.cursor;
        lerSePreciso(completo.mensagens, id);
        return;
      }
      cursorRef.current = r.cursor;
      if (r.mensagens.length) {
        const novidade = mesclarMensagens(mensagensRef.current, r.mensagens) !== mensagensRef.current;
        setMensagens((atuais) => mesclarMensagens(atuais, r.mensagens));
        lerSePreciso(r.mensagens, id);
        if (novidade) callbacks.current.aoMudar?.();
      }
    } catch (e) {
      if (e instanceof NetworkError || (e instanceof ApiError && e.status >= 500)) setSemConexao(true);
    }
  }, [lerSePreciso]);
  useAtualizacaoPeriodica(atualizar, INTERVALO_CONVERSA_MS, !!conversaId && !carregando && !erro);

  const carregarAnteriores = useCallback(async () => {
    const id = conversaRef.current;
    const primeira = mensagens.find((m) => !m.estadoEnvio);
    if (!id || !primeira || carregandoAnteriores) return;
    setCarregandoAnteriores(true);
    try {
      const r = await buscarMensagens(id, { antesDe: primeira.idMensagem });
      if (conversaRef.current !== id) return;
      setMensagens((atuais) => mesclarMensagens(atuais, r.mensagens));
      setTemMais(r.temMais);
    } catch (e) {
      setErro(mensagemErro(e, "Não foi possível carregar as mensagens anteriores."));
    } finally {
      setCarregandoAnteriores(false);
    }
  }, [mensagens, carregandoAnteriores]);

  /** Envia (ou reenvia, com a mesma chave) uma mensagem. Devolve true se o servidor confirmou. */
  const transmitir = useCallback(
    async (m: MensagemNaTela) => {
      const chave = m.chaveCliente;
      if (!destinatarioId || !chave) return false;
      setMensagens((atuais) => atuais.map((x) => (x.chaveCliente === chave ? { ...x, estadoEnvio: "enviando", erroEnvio: undefined } : x)));
      try {
        const respostaAId = m.resposta?.idMensagem ?? null;
        const confirmada = m.arquivoPendente
          ? await enviarImagemMensagem(destinatarioId, m.arquivoPendente, m.conteudo ?? "", chave, respostaAId)
          : await enviarMensagem(destinatarioId, m.conteudo ?? "", chave, respostaAId);
        if (m.previaLocal) URL.revokeObjectURL(m.previaLocal);
        setMensagens((atuais) => mesclarMensagens(atuais.filter((x) => x.chaveCliente !== chave), [confirmada]));
        callbacks.current.aoEnviar?.(confirmada);
        return true;
      } catch (e) {
        const bloqueado = e instanceof ApiError && e.status === 403;
        const motivo = bloqueado
          ? e.payload?.message || "Não é possível enviar mensagens nesta conversa."
          : e instanceof NetworkError
            ? "Sem conexão com o servidor."
            : mensagemErro(e, "Não foi possível enviar.");
        setMensagens((atuais) => atuais.map((x) => (x.chaveCliente === chave ? { ...x, estadoEnvio: "falhou", erroEnvio: motivo } : x)));
        if (bloqueado) callbacks.current.aoBloquear?.();
        return false;
      }
    },
    [destinatarioId]
  );

  const otimista = useCallback(
    (conteudo: string, respostaA: MensagemNaTela | null, extra: Partial<MensagemNaTela> = {}): MensagemNaTela => ({
      idMensagem: -Date.now() - Math.floor(Math.random() * 1000),
      conversaId: conversaRef.current ?? 0,
      remetenteId: idUsuario ?? 0,
      conteudo,
      dataEnvio: new Date().toISOString(),
      lida: false,
      dataLeitura: null,
      dataEdicao: null,
      excluida: false,
      minha: true,
      dataEntrega: null,
      resposta: respostaA ? resumoParaResposta(respostaA) : null,
      reacoes: [],
      chaveCliente: gerarChaveCliente(),
      estadoEnvio: "enviando",
      ...extra,
    }),
    [idUsuario]
  );

  const enviar = useCallback(
    (texto: string, respostaA: MensagemNaTela | null = null) => {
      const conteudo = texto.trim();
      if (!conteudo || !destinatarioId) return Promise.resolve(false);
      const nova = otimista(conteudo, respostaA);
      setMensagens((atuais) => [...atuais, nova]);
      return transmitir(nova);
    },
    [destinatarioId, otimista, transmitir]
  );

  /** Foto com legenda: aparece na hora (prévia local) e é confirmada pelo servidor. */
  const enviarImagem = useCallback(
    (arquivo: File, legenda: string, respostaA: MensagemNaTela | null = null) => {
      if (!destinatarioId) return Promise.resolve(false);
      const previa = URL.createObjectURL(arquivo);
      const nova = otimista(legenda.trim(), respostaA, { arquivoPendente: arquivo, previaLocal: previa });
      setMensagens((atuais) => [...atuais, nova]);
      return transmitir(nova);
    },
    [destinatarioId, otimista, transmitir]
  );

  const reenviar = useCallback(
    (chave: string) => {
      const m = mensagens.find((x) => x.chaveCliente === chave);
      return m ? transmitir(m) : Promise.resolve(false);
    },
    [mensagens, transmitir]
  );

  const descartar = useCallback((chave: string) => {
    setMensagens((atuais) => {
      const alvo = atuais.find((m) => m.chaveCliente === chave);
      if (alvo?.previaLocal) URL.revokeObjectURL(alvo.previaLocal);
      return atuais.filter((m) => m.chaveCliente !== chave);
    });
  }, []);

  const editar = useCallback(async (mensagemId: number, texto: string) => {
    const atualizada = await editarMensagem(mensagemId, texto.trim());
    setMensagens((atuais) => mesclarMensagens(atuais, [atualizada]));
    callbacks.current.aoMudar?.();
  }, []);

  const apagar = useCallback(async (mensagemId: number) => {
    await apagarMensagem(mensagemId);
    setMensagens((atuais) =>
      atuais.map((m) =>
        m.idMensagem === mensagemId ? { ...m, excluida: true, conteudo: null, urlImagem: null, reacoes: [], resposta: null } : m
      )
    );
    callbacks.current.aoMudar?.();
  }, []);

  /**
   * Reação otimista: aparece na hora; se o servidor recusar, volta como estava. Mesmo emoji de
   * novo remove (igual ao servidor).
   */
  const reagir = useCallback(
    async (mensagemId: number, emoji: string) => {
      const antes = mensagensRef.current.find((m) => m.idMensagem === mensagemId);
      if (!antes || !idUsuario) return;
      const minha = (antes.reacoes ?? []).find((r) => r.minha);
      const outras = (antes.reacoes ?? []).filter((r) => !r.minha);
      const novas: ReacaoMensagem[] = minha?.emoji === emoji ? outras : [...outras, { emoji, usuarioId: idUsuario, minha: true }];
      setMensagens((atuais) => atuais.map((m) => (m.idMensagem === mensagemId ? { ...m, reacoes: novas } : m)));
      try {
        const confirmada = await reagirMensagem(mensagemId, emoji);
        setMensagens((atuais) => mesclarMensagens(atuais, [confirmada]));
      } catch (e) {
        setMensagens((atuais) => atuais.map((m) => (m.idMensagem === mensagemId ? { ...m, reacoes: antes.reacoes } : m)));
        throw e;
      }
    },
    [idUsuario]
  );

  /** Avisa o servidor que a pessoa está digitando (no máximo a cada 2,5 s). */
  const ultimoAvisoRef = useRef(0);
  const avisarDigitacao = useCallback(() => {
    const id = conversaRef.current;
    if (!id) return;
    const agora = Date.now();
    if (agora - ultimoAvisoRef.current < INTERVALO_DIGITANDO_MS) return;
    ultimoAvisoRef.current = agora;
    avisarDigitando(id).catch(() => undefined);
  }, []);

  return {
    mensagens,
    carregando,
    erro,
    semConexao,
    temMais,
    carregandoAnteriores,
    presenca,
    digitando,
    primeiraNaoLidaId,
    naoLidasAoAbrir,
    carregarAnteriores,
    enviar,
    enviarImagem,
    reenviar,
    descartar,
    editar,
    apagar,
    reagir,
    avisarDigitacao,
  };
}
