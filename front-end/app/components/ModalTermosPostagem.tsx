"use client";

import { useEffect, useState } from "react";
import { Loader2, ScrollText, ShieldCheck, X } from "lucide-react";

import Modal from "./ui/Modal";
import Alerta from "./ui/Alerta";
import { cls } from "./ui/estilos";
import { mensagemErro } from "../lib/api";
import { aceitarTermosPostagem, listarTermosPostagem } from "../services/termoPostagem.service";
import { TermoPostagem } from "../types/TermoPostagem";

/**
 * Termos de postagem definidos pelo ADM (GET /termo-postagem). Aparece antes da primeira
 * publicação (renderize só enquanto aberto): o usuário lê, marca "li e aceito" e o aceite é registrado
 * (POST /termo-postagem/aceitar). Depois disso a publicação segue normalmente.
 */
export default function ModalTermosPostagem({
  onAceito,
  onCancelar,
}: {
  /** Chamado depois que o servidor registrou o aceite. */
  onAceito: () => void;
  onCancelar: () => void;
}) {
  const [termos, setTermos] = useState<TermoPostagem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [concordo, setConcordo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function buscarTermos() {
    const lista = (await listarTermosPostagem()) ?? [];
    return [...lista].sort((a, b) => a.idTermoPostagem - b.idTermoPostagem);
  }

  /** Recarrega (ex.: o ADM mudou os termos enquanto a janela estava aberta). */
  async function carregar() {
    setCarregando(true);
    try {
      setTermos(await buscarTermos());
    } catch (error) {
      setErro(mensagemErro(error, "Não foi possível carregar os termos de postagem."));
    } finally {
      setCarregando(false);
    }
  }

  // O componente é montado só enquanto a janela está aberta: carrega os termos ao abrir.
  useEffect(() => {
    let ativo = true;
    buscarTermos()
      .then((lista) => ativo && setTermos(lista))
      .catch((error) => ativo && setErro(mensagemErro(error, "Não foi possível carregar os termos de postagem.")))
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, []);

  async function aceitar() {
    setEnviando(true);
    setErro("");
    try {
      await aceitarTermosPostagem(termos.map((t) => t.idTermoPostagem));
      onAceito();
    } catch (error) {
      setErro(mensagemErro(error, "Não foi possível registrar o aceite."));
      // Termos mudaram enquanto a janela estava aberta: recarrega para a pessoa ler a versão atual.
      carregar();
      setConcordo(false);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      aberto
      titulo="Termos de postagem"
      descricao="Antes da sua primeira publicação, leia e aceite as regras definidas pela administração do PitcherX."
      onFechar={onCancelar}
      ocupado={enviando}
      largura="max-w-xl"
    >
      {erro && <Alerta className="mb-4">{erro}</Alerta>}

      {carregando ? (
        <div className="space-y-2" aria-label="Carregando termos">
          <div className={`${cls.skeleton} h-16 w-full rounded-xl`} />
          <div className={`${cls.skeleton} h-16 w-full rounded-xl`} />
        </div>
      ) : (
        <ol className="max-h-[45vh] space-y-3 overflow-y-auto pr-1">
          {termos.map((termo, i) => (
            <li key={termo.idTermoPostagem} className="rounded-xl border border-ink-100 bg-ink-25 px-4 py-3">
              <h3 className="flex items-center gap-2 font-display text-[14px] font-semibold text-ink-900">
                <ScrollText size={14} className="shrink-0 text-brand-600" aria-hidden="true" />
                {i + 1}. {termo.tituloTermoPostagem}
              </h3>
              <p className="mt-1 whitespace-pre-line break-words text-[13px] leading-relaxed text-ink-600">
                {termo.descricaoTermoPostagem}
              </p>
            </li>
          ))}
        </ol>
      )}

      <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-[13.5px] font-medium text-ink-800">
        <input
          type="checkbox"
          checked={concordo}
          disabled={carregando || enviando || termos.length === 0}
          onChange={(e) => setConcordo(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-brand-600"
        />
        Li e aceito os termos de postagem do PitcherX.
      </label>

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={aceitar}
          disabled={!concordo || enviando || carregando}
          className={`${cls.btnPrimario} !text-[13px]`}
        >
          {enviando ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <ShieldCheck size={15} aria-hidden="true" />}
          Aceitar e publicar
        </button>
        <button type="button" onClick={onCancelar} disabled={enviando} className={`${cls.btnSecundario} !text-[13px]`}>
          <X size={15} aria-hidden="true" /> Agora não
        </button>
      </div>
    </Modal>
  );
}
