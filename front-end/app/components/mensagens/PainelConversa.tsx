"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ImagePlus,
  Loader2,
  Lock,
  ShieldCheck,
  Search,
  SendHorizontal,
  UserRound,
  WifiOff,
  X,
} from "lucide-react";
import Alerta from "../ui/Alerta";
import Modal from "../ui/Modal";
import { cls } from "../ui/estilos";
import { useFeedback } from "../ui/FeedbackProvider";
import BolhaMensagem from "./BolhaMensagem";
import CompositorMensagem from "./CompositorMensagem";
import { AvatarPresenca, Digitando, Tiques } from "./Pecas";
import "./mensagens.css";
import { mensagemErro } from "../../lib/api";
import { parseDataFlexivel } from "../../lib/date";
import { liberarFoto, prepararFoto } from "../../lib/imagemPerfil";
import { chaveDia, explicacaoSituacao, podeEditar, primeiroNome, rotuloDia, statusEntrega, textoPresenca } from "../../lib/mensagens";
import { useConversa } from "../../hook/useConversa";
import { Mensagem, MensagemNaTela, ParticipanteConversa, SituacaoConversa } from "../../types/Mensagem";

interface Props {
  conversaId: number | null;
  participante: ParticipanteConversa;
  podeEnviar: boolean;
  situacao: SituacaoConversa;
  motivo: string | null;
  idUsuario: number;
  onVoltar: () => void;
  onRecarregar: () => void;
  onLida: (conversaId: number) => void;
  onEnviada: (mensagem: Mensagem) => void;
  onBloqueada: () => void;
  /** Algo mudou na conversa: a lista atualiza a prévia. */
  onMudou: () => void;
}

/** Distância do fim (px) abaixo da qual a conversa acompanha as mensagens novas. */
const LIMIAR_FIM = 120;

export default function PainelConversa({
  conversaId,
  participante,
  podeEnviar,
  situacao,
  motivo,
  idUsuario,
  onVoltar,
  onRecarregar,
  onLida,
  onEnviada,
  onBloqueada,
  onMudou,
}: Props) {
  const { notificar } = useFeedback();
  const conversa = useConversa({
    conversaId,
    destinatarioId: participante.idUsuario,
    idUsuario,
    aoLer: onLida,
    aoEnviar: onEnviada,
    aoBloquear: onBloqueada,
    aoMudar: onMudou,
  });
  const { mensagens } = conversa;
  const pessoa = conversa.presenca ?? participante;
  const nome = participante.nomeUsuario;

  const [respostaA, setRespostaA] = useState<MensagemNaTela | null>(null);
  const [editando, setEditando] = useState<MensagemNaTela | null>(null);
  const [foto, setFoto] = useState<{ arquivo: File; url: string } | null>(null);
  const [imagemAberta, setImagemAberta] = useState<string | null>(null);
  const [info, setInfo] = useState<MensagemNaTela | null>(null);
  const [arrastandoArquivo, setArrastandoArquivo] = useState(false);

  // ---- rolagem: acompanha o fim, a não ser que a pessoa tenha subido para ler o histórico
  const rolagemRef = useRef<HTMLDivElement>(null);
  const divisorRef = useRef<HTMLDivElement>(null);
  const noFimRef = useRef(true);
  const alturaAntesRef = useRef<number | null>(null);
  const ultimaRef = useRef<string>("");
  const [noFim, setNoFim] = useState(true);
  const [longeDoFim, setLongeDoFim] = useState(false);
  /** Maior id visto com a conversa no fim: as recebidas depois dele contam como "novas abaixo". */
  const [vistoAte, setVistoAte] = useState(0);
  const elementos = useRef(new Map<number, HTMLDivElement>());
  const [destaqueId, setDestaqueId] = useState<number | null>(null);
  const irParaPendente = useRef<number | null>(null);

  const novasAbaixo = useMemo(
    () => (noFim ? 0 : mensagens.filter((m) => !m.minha && m.idMensagem > vistoAte).length),
    [noFim, mensagens, vistoAte]
  );

  /** Só rola: o evento de rolagem atualiza o resto (noFim, contador, botão). */
  const irParaOFim = useCallback((suave = false) => {
    const el = rolagemRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: suave ? "smooth" : "auto" });
    noFimRef.current = true;
  }, []);

  function aoRolar() {
    const el = rolagemRef.current;
    if (!el) return;
    const distancia = el.scrollHeight - el.scrollTop - el.clientHeight;
    noFimRef.current = distancia < LIMIAR_FIM;
    setNoFim(noFimRef.current);
    setLongeDoFim(distancia > 320);
    if (noFimRef.current) {
      const maior = mensagens.reduce((max, m) => Math.max(max, m.idMensagem), 0);
      setVistoAte((atual) => Math.max(atual, maior));
    }
  }

  /** Rola até uma mensagem e pisca o balão (resposta citada, busca). */
  const destacar = useCallback((id: number) => {
    const alvo = elementos.current.get(id);
    if (!alvo) return false;
    alvo.scrollIntoView({ block: "center", behavior: "smooth" });
    setDestaqueId(null);
    window.requestAnimationFrame(() => setDestaqueId(id));
    window.setTimeout(() => setDestaqueId((atual) => (atual === id ? null : atual)), 1900);
    return true;
  }, []);

  const { carregarAnteriores, temMais } = conversa;
  const irPara = useCallback(
    (id: number) => {
      if (destacar(id)) return;
      if (!temMais) {
        notificar("Essa mensagem não está mais disponível.", "info");
        return;
      }
      // Ainda não carregada: busca as anteriores até encontrá-la.
      irParaPendente.current = id;
      alturaAntesRef.current = rolagemRef.current?.scrollHeight ?? null;
      carregarAnteriores();
    },
    [destacar, temMais, carregarAnteriores, notificar]
  );

  useLayoutEffect(() => {
    const el = rolagemRef.current;
    if (!el || mensagens.length === 0) return;
    // Mensagens antigas inseridas no topo: mantém o ponto de leitura.
    if (alturaAntesRef.current !== null) {
      el.scrollTop += el.scrollHeight - alturaAntesRef.current;
      alturaAntesRef.current = null;
      const pendente = irParaPendente.current;
      if (pendente !== null) {
        if (destacar(pendente)) irParaPendente.current = null;
        else if (conversa.temMais) {
          alturaAntesRef.current = el.scrollHeight;
          carregarAnteriores();
        } else irParaPendente.current = null;
      }
      return;
    }
    const ultima = mensagens[mensagens.length - 1];
    const chave = `${ultima.chaveCliente ?? ultima.idMensagem}`;
    if (chave === ultimaRef.current) return;
    const primeiraVez = ultimaRef.current === "";
    ultimaRef.current = chave;
    if (primeiraVez && divisorRef.current) {
      // Abriu com mensagens não lidas: começa no separador, como nos apps de conversa.
      el.scrollTop = Math.max(0, divisorRef.current.offsetTop - 80);
      noFimRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < LIMIAR_FIM;
    } else if (primeiraVez || noFimRef.current || ultima.minha) {
      el.scrollTop = el.scrollHeight;
      noFimRef.current = true;
    }
    // Recebida com a pessoa lendo mais acima: o contador do botão "ir para o fim" é derivado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mensagens]);

  // "digitando…" no fim da conversa: acompanha se a pessoa já estava no fim.
  useEffect(() => {
    if (conversa.digitando && noFimRef.current) irParaOFim(true);
  }, [conversa.digitando, irParaOFim]);

  // O conteúdo cresce depois de renderizar (foto terminando de carregar, reação, "digitando…"):
  // quem estava no fim continua no fim.
  const conteudoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const conteudo = conteudoRef.current;
    const el = rolagemRef.current;
    if (!conteudo || !el || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(() => {
      if (noFimRef.current) el.scrollTop = el.scrollHeight;
    });
    observador.observe(conteudo);
    return () => observador.disconnect();
  }, [conversa.carregando, conversa.erro]);

  async function voltarAoTopo() {
    alturaAntesRef.current = rolagemRef.current?.scrollHeight ?? null;
    await carregarAnteriores();
  }

  // ---- busca dentro da conversa (nas mensagens carregadas)
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [termo, setTermo] = useState("");
  const [indiceBusca, setIndiceBusca] = useState(0);
  const resultados = useMemo(() => buscarNasMensagens(mensagens, termo), [termo, mensagens]);
  function mudarTermo(valor: string) {
    setTermo(valor);
    // Começa pela ocorrência mais recente, como nos apps de conversa.
    const achados = buscarNasMensagens(mensagens, valor);
    setIndiceBusca(Math.max(0, achados.length - 1));
    if (achados.length) destacar(achados[achados.length - 1]);
  }
  function navegarBusca(direcao: -1 | 1) {
    if (!resultados.length) return;
    const proximo = (indiceBusca + direcao + resultados.length) % resultados.length;
    setIndiceBusca(proximo);
    destacar(resultados[proximo]);
  }

  // ---- fotos
  const escolherFoto = useCallback(
    async (arquivo: File) => {
      const r = await prepararFoto(arquivo);
      if (!r.ok) {
        notificar(r.erro);
        return;
      }
      if (r.foto?.tipo === "nova") setFoto({ arquivo: r.foto.arquivo, url: r.foto.previewUrl });
    },
    [notificar]
  );
  function fecharFoto() {
    if (foto) liberarFoto({ tipo: "nova", arquivo: foto.arquivo, previewUrl: foto.url });
    setFoto(null);
  }
  function enviarFoto(legenda: string) {
    if (!foto) return;
    conversa.enviarImagem(foto.arquivo, legenda, respostaA);
    setRespostaA(null);
    fecharFoto();
    irParaOFim();
  }

  // ---- ações das mensagens (estáveis para o memo dos balões)
  const responder = useCallback((m: MensagemNaTela) => {
    setEditando(null);
    setRespostaA(m);
  }, []);
  const editar = useCallback((m: MensagemNaTela) => {
    setRespostaA(null);
    setEditando(m);
  }, []);
  const { reagir, apagar, reenviar, descartar } = conversa;
  const verImagem = useCallback((url: string) => setImagemAberta(url), []);
  const verInfo = useCallback((m: MensagemNaTela) => setInfo(m), []);

  async function salvarEdicao(texto: string) {
    if (!editando) return false;
    try {
      await conversa.editar(editando.idMensagem, texto);
      return true;
    } catch (e) {
      notificar(mensagemErro(e, "Não foi possível editar a mensagem."));
      return false;
    }
  }

  function editarUltima() {
    const ultima = [...mensagens].reverse().find((m) => m.minha && !m.estadoEnvio && !m.excluida && m.conteudo && podeEditar(m));
    if (ultima) editar(ultima);
  }

  const presencaTexto = conversa.digitando ? null : podeEnviar ? textoPresenca(pessoa) : "Somente leitura";

  return (
    <section
      className="relative flex h-full min-h-0 flex-col"
      aria-label={`Conversa com ${nome}`}
      onDragOver={(e) => {
        if (!podeEnviar || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setArrastandoArquivo(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setArrastandoArquivo(false);
      }}
      onDrop={(e) => {
        if (!podeEnviar) return;
        e.preventDefault();
        setArrastandoArquivo(false);
        const arquivo = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
        if (arquivo) escolherFoto(arquivo);
        else if (e.dataTransfer.files.length) notificar("Só é possível enviar fotos (JPG, PNG ou WEBP).");
      }}
    >
      {/* Cabeçalho */}
      <header className="z-10 flex items-center gap-2 border-b border-ink-100 bg-white/90 px-2 py-2.5 backdrop-blur sm:px-4">
        <button type="button" onClick={onVoltar} className={`${cls.btnIcone} md:hidden`} aria-label="Voltar para as conversas">
          <ArrowLeft size={19} aria-hidden="true" />
        </button>
        <Link href={`/perfil/${participante.idUsuario}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-0.5 hover:opacity-90">
          <AvatarPresenca url={participante.urlImagemUsuario} nome={nome} tamanho={42} online={!!pessoa.online && podeEnviar} />
          <div className="min-w-0">
            <p className="font-display truncate text-[15.5px] font-bold leading-tight text-ink-900">{nome}</p>
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px] leading-tight text-ink-500" aria-live="polite">
              {conversa.digitando ? (
                <Digitando />
              ) : pessoa.online && podeEnviar ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" /> {presencaTexto}
                </span>
              ) : !podeEnviar ? (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Lock size={11} aria-hidden="true" /> {presencaTexto}
                </span>
              ) : (
                <span className="truncate">{presencaTexto || "\u00a0"}</span>
              )}
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => {
            setBuscaAberta((v) => !v);
            setTermo("");
          }}
          className={cls.btnIcone}
          aria-label="Buscar nesta conversa"
          aria-expanded={buscaAberta}
          title="Buscar nesta conversa"
        >
          <Search size={18} aria-hidden="true" />
        </button>
        <Link href={`/perfil/${participante.idUsuario}`} className={`${cls.btnIcone} hidden sm:inline-flex`} aria-label={`Ver perfil de ${nome}`} title="Ver perfil">
          <UserRound size={18} aria-hidden="true" />
        </Link>
      </header>

      {buscaAberta && (
        <div className="z-10 flex items-center gap-2 border-b border-ink-100 bg-brand-50/70 px-3 py-2">
          <label className="relative flex-1">
            <span className="sr-only">Buscar mensagem</span>
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              value={termo}
              onChange={(e) => mudarTermo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  navegarBusca(e.shiftKey ? 1 : -1);
                } else if (e.key === "Escape") setBuscaAberta(false);
              }}
              placeholder="Buscar nas mensagens carregadas"
              className="w-full rounded-xl border border-ink-100 bg-white py-1.5 pl-8 pr-3 text-[13.5px] outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-100"
              autoFocus
            />
          </label>
          <span className="w-14 shrink-0 text-center text-[12px] tabular-nums text-ink-500" aria-live="polite">
            {termo.trim().length >= 2 ? (resultados.length ? `${indiceBusca + 1} de ${resultados.length}` : "0") : ""}
          </span>
          <button type="button" onClick={() => navegarBusca(-1)} disabled={!resultados.length} className={`${cls.btnIcone} !h-8 !w-8`} aria-label="Resultado anterior">
            <ChevronUp size={17} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => navegarBusca(1)} disabled={!resultados.length} className={`${cls.btnIcone} !h-8 !w-8`} aria-label="Próximo resultado">
            <ChevronDown size={17} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setBuscaAberta(false)} className={`${cls.btnIcone} !h-8 !w-8`} aria-label="Fechar busca">
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      )}

      {conversa.semConexao && (
        <p className="z-10 flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-5 py-2 text-[12.5px] text-amber-800" role="status">
          <WifiOff size={14} aria-hidden="true" /> Sem conexão com o servidor. As mensagens novas aparecem assim que a conexão voltar.
        </p>
      )}

      {/* Histórico */}
      <div className="mx-fundo relative min-h-0 flex-1">
        <div ref={rolagemRef} onScroll={aoRolar} className="mx-rolagem h-full overflow-y-auto px-3 pb-4 pt-2 sm:px-[5%] xl:px-[8%]">
          {conversa.carregando ? (
            <div className="space-y-3 pt-4" aria-label="Carregando mensagens">
              {[44, 60, 36, 52, 30].map((w, i) => (
                <div key={i} className={`flex ${i % 2 ? "justify-end" : "justify-start"}`}>
                  <div className={`${cls.skeleton} h-10 rounded-[20px]`} style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          ) : conversa.erro ? (
            <div className="pt-4">
              <Alerta onTentarNovamente={onRecarregar}>{conversa.erro}</Alerta>
            </div>
          ) : (
            <div ref={conteudoRef} role="log" aria-live="polite" aria-relevant="additions">
              {temMais ? (
                <div className="flex justify-center py-3">
                  <button
                    type="button"
                    onClick={voltarAoTopo}
                    disabled={conversa.carregandoAnteriores}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-100 bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-brand-700 shadow-sm hover:bg-brand-50"
                  >
                    {conversa.carregandoAnteriores && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                    Carregar mensagens anteriores
                  </button>
                </div>
              ) : (
                <div className="flex justify-center pb-2 pt-4">
                  <p className="flex max-w-md items-start gap-2 rounded-2xl border border-brand-100 bg-white/85 px-3.5 py-2 text-left text-[12px] leading-snug text-ink-600 shadow-[0_6px_18px_-14px_rgba(86,19,190,0.6)] backdrop-blur">
                    <ShieldCheck size={15} className="mt-px shrink-0 text-brand-600" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold text-ink-800">Conversa privada.</strong> Somente você e {primeiroNome(nome)} podem ver esta
                      conversa. Nem a administração tem acesso.
                    </span>
                  </p>
                </div>
              )}

              {mensagens.length === 0 && (
                <div className="flex flex-col items-center px-6 py-10 text-center">
                  <AvatarPresenca url={participante.urlImagemUsuario} nome={nome} tamanho={80} online={!!pessoa.online && podeEnviar} />
                  <p className="mt-3 font-display text-[17px] font-bold text-ink-900">{nome}</p>
                  <p className="mt-1 max-w-sm text-[13px] leading-5 text-ink-500">
                    {podeEnviar ? "Diga oi! 👋 Envie a primeira mensagem para começar a conversa." : "Ainda não há mensagens nesta conversa."}
                  </p>
                </div>
              )}

              {mensagens.map((m, i) => {
                const anterior = mensagens[i - 1];
                const proxima = mensagens[i + 1];
                const novoDia = !anterior || chaveDia(anterior.dataEnvio) !== chaveDia(m.dataEnvio);
                const naoLidasAqui = m.idMensagem === conversa.primeiraNaoLidaId && !m.minha;
                const inicioGrupo = novoDia || naoLidasAqui || !anterior || anterior.minha !== m.minha;
                const proximaNovoDia = !!proxima && chaveDia(proxima.dataEnvio) !== chaveDia(m.dataEnvio);
                const proximaNaoLida = !!proxima && proxima.idMensagem === conversa.primeiraNaoLidaId && !proxima.minha;
                const fimGrupo = !proxima || proxima.minha !== m.minha || proximaNovoDia || proximaNaoLida;
                return (
                  <Fragment key={m.chaveCliente ?? m.idMensagem}>
                    {novoDia && (
                      <div className="sticky top-1 z-[6] flex items-center justify-center gap-3 py-2.5" role="separator">
                        <span className="hidden h-px w-12 bg-gradient-to-l from-brand-200 to-transparent sm:block" aria-hidden="true" />
                        <span className="rounded-full border border-brand-100 bg-white/95 px-3 py-1 text-[11.5px] font-bold uppercase tracking-[0.08em] text-brand-700 shadow-sm backdrop-blur">
                          {rotuloDia(m.dataEnvio)}
                        </span>
                        <span className="hidden h-px w-12 bg-gradient-to-r from-brand-200 to-transparent sm:block" aria-hidden="true" />
                      </div>
                    )}
                    {naoLidasAqui && (
                      <div ref={divisorRef} className="my-3 flex items-center gap-3" role="separator">
                        <span className="h-px flex-1 bg-accent-300" aria-hidden="true" />
                        <span className="rounded-full bg-accent-500 px-3 py-0.5 text-[11.5px] font-bold text-white shadow-glow-flare">
                          {conversa.naoLidasAoAbrir > 1 ? `${conversa.naoLidasAoAbrir} mensagens não lidas` : "1 mensagem não lida"}
                        </span>
                        <span className="h-px flex-1 bg-accent-300" aria-hidden="true" />
                      </div>
                    )}
                    <div
                      ref={(el) => {
                        if (el) elementos.current.set(m.idMensagem, el);
                        else elementos.current.delete(m.idMensagem);
                      }}
                      className={destaqueId === m.idMensagem ? "mx-destaque" : undefined}
                    >
                      <BolhaMensagem
                        mensagem={m}
                        participante={participante}
                        inicioGrupo={inicioGrupo}
                        fimGrupo={fimGrupo}
                        podeInteragir={podeEnviar}
                        termoBusca={buscaAberta ? termo : undefined}
                        menuParaCima={!proxima || i >= mensagens.length - 3}
                        onResponder={responder}
                        onReagir={reagir}
                        onEditar={editar}
                        onApagar={apagar}
                        onReenviar={reenviar}
                        onDescartar={descartar}
                        onVerImagem={verImagem}
                        onInfo={verInfo}
                        onIrPara={irPara}
                      />
                    </div>
                  </Fragment>
                );
              })}

              {conversa.digitando && podeEnviar && (
                <div className="mt-3.5 flex justify-start" aria-hidden="true">
                  <div className="mx-balao mx-balao--dele mx-balao--fim-dele mx-entrada px-4 py-3 text-brand-400">
                    <span className="mx-pontos">
                      <span />
                      <span />
                      <span />
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {(longeDoFim || novasAbaixo > 0) && !conversa.carregando && (
          <button
            type="button"
            onClick={() => irParaOFim(true)}
            className="mx-surgir absolute bottom-4 right-4 z-10 flex h-11 w-11 items-center justify-center rounded-2xl border border-brand-100 bg-white text-brand-700 shadow-popover transition-colors hover:bg-brand-50"
            aria-label={novasAbaixo ? `${novasAbaixo} mensagens novas. Ir para o fim` : "Ir para o fim da conversa"}
          >
            <ChevronDown size={22} aria-hidden="true" />
            {novasAbaixo > 0 && (
              <span className="absolute -top-1.5 -left-1.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-accent-500 px-1 text-[11px] font-bold text-white">
                {novasAbaixo}
              </span>
            )}
          </button>
        )}

        {arrastandoArquivo && (
          <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-400 bg-white/85 text-brand-700 backdrop-blur-sm">
            <ImagePlus size={34} aria-hidden="true" />
            <p className="mt-2 font-semibold">Solte a foto para enviar a {primeiroNome(nome)}</p>
          </div>
        )}
      </div>

      {/* Envio ou aviso de bloqueio */}
      {podeEnviar ? (
        <CompositorMensagem
          nome={nome}
          chaveRascunho={`pitcherx:rascunho:${idUsuario}:${participante.idUsuario}`}
          respostaA={respostaA}
          nomeAutorResposta={primeiroNome(nome)}
          editando={editando}
          onEnviar={(texto) => {
            conversa.enviar(texto, respostaA);
            setRespostaA(null);
            irParaOFim();
          }}
          onSalvarEdicao={salvarEdicao}
          onCancelarResposta={() => setRespostaA(null)}
          onCancelarEdicao={() => setEditando(null)}
          onEscolherFoto={escolherFoto}
          onDigitando={conversa.avisarDigitacao}
          onEditarUltima={editarUltima}
        />
      ) : (
        <div className="m-3 flex items-start gap-3 rounded-2xl border border-ink-100 bg-white px-4 py-3.5 shadow-sm sm:mx-5" role="note">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink-50 text-ink-500">
            <Lock size={16} aria-hidden="true" />
          </span>
          <div className="text-[13px] leading-5 text-ink-700">
            <p>{explicacaoSituacao(situacao, nome, motivo)}</p>
            <Link href={`/perfil/${participante.idUsuario}`} className="mt-1 inline-block font-semibold text-brand-700 hover:underline">
              Ver perfil de {nome}
            </Link>
          </div>
        </div>
      )}

      {foto && <PreviaFoto url={foto.url} nome={primeiroNome(nome)} onCancelar={fecharFoto} onEnviar={enviarFoto} />}
      {imagemAberta && <VisualizadorImagem url={imagemAberta} onFechar={() => setImagemAberta(null)} />}
      <Modal aberto={!!info} onFechar={() => setInfo(null)} titulo="Dados da mensagem" largura="max-w-sm">
        {info && <DadosMensagem mensagem={info} />}
      </Modal>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------

/** Ids das mensagens carregadas que contêm o termo (a partir de 2 letras). */
function buscarNasMensagens(mensagens: MensagemNaTela[], termo: string): number[] {
  const t = termo.trim().toLocaleLowerCase("pt-BR");
  if (t.length < 2) return [];
  return mensagens.filter((m) => !m.excluida && (m.conteudo ?? "").toLocaleLowerCase("pt-BR").includes(t)).map((m) => m.idMensagem);
}

/** Prévia da foto antes de enviar, com legenda (ocupa o painel da conversa). */
function PreviaFoto({ url, nome, onCancelar, onEnviar }: { url: string; nome: string; onCancelar: () => void; onEnviar: (legenda: string) => void }) {
  const [legenda, setLegenda] = useState("");
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") onCancelar();
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onCancelar]);
  return (
    <div className="mx-surgir mx-fundo absolute inset-0 z-30 flex flex-col" role="dialog" aria-label="Enviar foto">
      <div className="flex items-center gap-2 px-3 py-3">
        <button type="button" onClick={onCancelar} className={cls.btnIcone} aria-label="Cancelar envio da foto">
          <X size={20} aria-hidden="true" />
        </button>
        <p className="font-semibold text-ink-800">Enviar foto para {nome}</p>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="Prévia da foto" className="max-h-full max-w-full rounded-3xl border-4 border-white object-contain shadow-[0_24px_50px_-24px_rgba(86,19,190,0.6)]" />
      </div>
      <form
        className="flex items-center gap-2 px-3 pb-4 sm:px-8"
        onSubmit={(e) => {
          e.preventDefault();
          onEnviar(legenda);
        }}
      >
        <label className="sr-only" htmlFor="legenda-foto">
          Legenda
        </label>
        <input
          id="legenda-foto"
          value={legenda}
          onChange={(e) => setLegenda(e.target.value.slice(0, 2000))}
          placeholder="Adicione uma legenda…"
          className="min-w-0 flex-1 rounded-2xl border border-ink-100 bg-white px-4 py-3 text-[15px] text-ink-900 shadow-sm outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-100"
          autoFocus
        />
        <button
          type="submit"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-glow-lg transition-transform hover:-translate-y-px active:scale-95"
          aria-label="Enviar foto"
        >
          <SendHorizontal size={20} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

/** Foto em tela cheia. Fecha com Esc ou clicando fora. */
function VisualizadorImagem({ url, onFechar }: { url: string; onFechar: () => void }) {
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
    }
    document.addEventListener("keydown", tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = overflow;
    };
  }, [onFechar]);
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#0B0518]/95" role="dialog" aria-modal="true" aria-label="Foto" onClick={onFechar}>
      <div className="flex justify-end gap-1 p-3">
        {!url.startsWith("blob:") && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex h-10 w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/10"
            aria-label="Abrir a foto original em outra aba"
          >
            <ExternalLink size={19} aria-hidden="true" />
          </a>
        )}
        <button type="button" onClick={onFechar} className="flex h-10 w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/10" aria-label="Fechar">
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4 pb-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="Foto da conversa" className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
      </div>
    </div>
  );
}

function dataCompleta(valor: string | null | undefined): string {
  const d = parseDataFlexivel(valor);
  return d ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
}

/** "Dados da mensagem": quando foi enviada, entregue e lida. */
function DadosMensagem({ mensagem: m }: { mensagem: MensagemNaTela }) {
  const linhas = [
    { status: "enviada" as const, titulo: "Enviada", quando: m.dataEnvio },
    { status: "entregue" as const, titulo: "Entregue", quando: m.dataEntrega ?? null },
    { status: "lida" as const, titulo: "Lida", quando: m.lida ? m.dataLeitura : null },
  ];
  return (
    <div>
      <div className="mx-balao mx-balao--minha mx-balao--fim-minha mb-4 ml-auto w-fit max-w-full px-3.5 py-2 text-[14px]">
        {m.conteudo || (m.urlImagem ? "📷 Foto" : "")}
      </div>
      <ul className="divide-y divide-ink-100">
        {linhas.map((l) => (
          <li key={l.titulo} className="flex items-center justify-between gap-3 py-2.5">
            <span className="flex items-center gap-2 text-[14px] font-semibold text-ink-800">
              <Tiques status={l.status} /> {l.titulo}
            </span>
            <span className="text-[13px] text-ink-500">{dataCompleta(l.quando)}</span>
          </li>
        ))}
      </ul>
      {statusEntrega(m) === "enviada" && (
        <p className="mt-3 text-[12.5px] leading-5 text-ink-500">Ainda não chegou ao aparelho da outra pessoa: ela não abriu a PitcherX desde o envio.</p>
      )}
    </div>
  );
}
