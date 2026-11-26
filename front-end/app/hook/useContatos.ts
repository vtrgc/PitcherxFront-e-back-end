"use client";

import { useCallback, useRef, useState } from "react";
import { mensagemErro } from "../lib/api";
import { listarContatos } from "../services/mensagem.service";
import { ContatoMensagem } from "../types/Mensagem";
import { useAtualizacaoPeriodica } from "./useAtualizacaoPeriodica";

/** Atualiza "online" / "visto por último" dos contatos enquanto a lista está aberta. */
const INTERVALO_CONTATOS_MS = 20_000;

/**
 * Seguidores e pessoas seguidas com conexão aceita (GET /mensagem/contatos): com quem dá para
 * começar uma conversa. `ativo = false` não consulta nada (lista fechada).
 */
export function useContatos(ativo = true) {
  const [contatos, setContatos] = useState<ContatoMensagem[] | null>(null);
  const [erro, setErro] = useState("");
  const carregouRef = useRef(false);

  const carregar = useCallback(async () => {
    try {
      const lista = await listarContatos();
      setContatos(lista);
      setErro("");
      carregouRef.current = true;
    } catch (e) {
      if (!carregouRef.current) setErro(mensagemErro(e, "Não foi possível carregar seus contatos."));
    }
  }, []);

  useAtualizacaoPeriodica(carregar, INTERVALO_CONTATOS_MS, ativo, true);

  const recarregar = useCallback(async () => {
    setErro("");
    await carregar();
  }, [carregar]);

  return { contatos, erro, recarregar };
}
