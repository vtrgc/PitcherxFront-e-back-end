"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  HandCoins,
  Inbox,
  Layers,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react";

import PageShell from "../components/PageShell";
import EmptyState from "../components/EmptyState";
import NotificacaoCard, { RespostaSolicitacao } from "../components/NotificacaoCard";
import Alerta from "../components/ui/Alerta";
import { cls } from "../components/ui/estilos";
import { useFeedback } from "../components/ui/FeedbackProvider";
import { useAuth } from "../context/AuthContext";
import { useNotificacoes } from "../context/NotificacoesContext";
import { ApiError, mensagemErro } from "../lib/api";
import {
  aceitarConexao,
  contarSolicitacoesPendentes,
  listarNotificacoes,
  marcarNotificacaoComoLida,
  marcarTodasNotificacoesComoLidas,
  recusarConexao,
} from "../services/conexao.service";
import {
  CategoriaNotificacao,
  ROTULO_CATEGORIA,
  ROTULO_PERIODO,
  agruparPorPeriodo,
  categoriaNotificacao,
  contarPorCategoria,
} from "../lib/notificacoes";
import { Notificacao } from "../types/Conexao";
import "./notificacoes.css";

const POR_PAGINA = 20;
type Filtro = "todas" | "naoLidas";
type FiltroCategoria = CategoriaNotificacao | "todas";

const ICONE_CATEGORIA: Record<FiltroCategoria, typeof Bell> = {
  todas: Layers,
  conexoes: Users,
  negociacoes: HandCoins,
  conta: UserRound,
  moderacao: ShieldCheck,
  outras: Bell,
};

/**
 * Notificações do usuário logado (GET /conexao/notificacoes, paginado), com marcar como
 * lida (uma/todas) e resposta direta às solicitações de conexão (o `referenciaId` da
 * notificação é o ID da conexão).
 *
 * Visual "central de atividade" do PitcherX: cabeçalho com resumo, filtros por estado
 * (todas / não lidas) e por assunto, lista agrupada por período e cartões por notificação.
 */
export default function NotificacoesPage() {
  const { usuario, isAdmin } = useAuth();
  const { notificar } = useFeedback();
  const { naoLidas, atualizarNaoLidas, definirNaoLidas } = useNotificacoes();

  const [itens, setItens] = useState<Notificacao[]>([]);
  const [pagina, setPagina] = useState(0);
  const [ultima, setUltima] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [categoria, setCategoria] = useState<FiltroCategoria>("todas");
  const [marcandoTodas, setMarcandoTodas] = useState(false);
  const [marcando, setMarcando] = useState<Set<number>>(new Set());
  const [respondendo, setRespondendo] = useState<Set<number>>(new Set());
  const [respostas, setRespostas] = useState<Record<number, RespostaSolicitacao>>({});
  const [pendentes, setPendentes] = useState<number | null>(null);

  const buscar = useCallback(
    async (p: number) => {
      setCarregando(true);
      setErro("");
      try {
        const resultado = await listarNotificacoes(p, POR_PAGINA);
        setItens((atual) => {
          const base = p === 0 ? [] : atual;
          const ids = new Set(base.map((n) => n.idNotificacao));
          return [...base, ...resultado.itens.filter((n) => !ids.has(n.idNotificacao))];
        });
        setPagina(p);
        setUltima(resultado.ultima);
        if (p === 0) atualizarNaoLidas();
      } catch (error) {
        setErro(mensagemErro(error, "Não foi possível carregar as notificações."));
      } finally {
        setCarregando(false);
      }
    },
    [atualizarNaoLidas]
  );

  useEffect(() => {
    buscar(0);
  }, [buscar]);

  useEffect(() => {
    if (!usuario || isAdmin) return;
    contarSolicitacoesPendentes(usuario.idUsuario)
      .then(setPendentes)
      .catch(() => setPendentes(null));
  }, [usuario, isAdmin, respostas]);

  const visiveis = useMemo(
    () =>
      itens.filter(
        (n) => (filtro === "todas" || !n.lida) && (categoria === "todas" || categoriaNotificacao(n.tipo) === categoria)
      ),
    [itens, filtro, categoria]
  );
  const grupos = useMemo(() => agruparPorPeriodo(visiveis), [visiveis]);
  const porCategoria = useMemo(() => contarPorCategoria(itens), [itens]);
  // Só mostra os assuntos que existem nas notificações carregadas (e o escolhido, se houver).
  const categoriasVisiveis = (Object.keys(ROTULO_CATEGORIA) as CategoriaNotificacao[]).filter(
    (c) => porCategoria[c].total > 0 || c === categoria
  );

  function alternar(conjunto: Set<number>, id: number, ativo: boolean) {
    const novo = new Set(conjunto);
    if (ativo) novo.add(id);
    else novo.delete(id);
    return novo;
  }

  async function marcarLida(n: Notificacao, silencioso = false) {
    if (n.lida) return;
    setMarcando((s) => alternar(s, n.idNotificacao, true));
    try {
      await marcarNotificacaoComoLida(n.idNotificacao);
      setItens((atual) => atual.map((x) => (x.idNotificacao === n.idNotificacao ? { ...x, lida: true } : x)));
      definirNaoLidas((v) => v - 1);
    } catch (error) {
      if (!silencioso) notificar(mensagemErro(error, "Não foi possível marcar a notificação como lida."));
    } finally {
      setMarcando((s) => alternar(s, n.idNotificacao, false));
    }
  }

  async function marcarTodas() {
    setMarcandoTodas(true);
    try {
      await marcarTodasNotificacoesComoLidas();
      setItens((atual) => atual.map((x) => ({ ...x, lida: true })));
      definirNaoLidas(0);
      notificar("Todas as notificações foram marcadas como lidas.", "sucesso");
    } catch (error) {
      notificar(mensagemErro(error, "Não foi possível marcar as notificações como lidas."));
    } finally {
      setMarcandoTodas(false);
    }
  }

  async function responder(n: Notificacao, aceitar: boolean) {
    const id = n.referenciaId;
    if (typeof id !== "number") return;
    setRespondendo((s) => alternar(s, n.idNotificacao, true));
    try {
      if (aceitar) await aceitarConexao(id);
      else await recusarConexao(id);
      setRespostas((r) => ({ ...r, [n.idNotificacao]: aceitar ? "aceita" : "recusada" }));
      notificar(aceitar ? "Solicitação aceita." : "Solicitação recusada.", "sucesso");
      marcarLida(n, true);
    } catch (error) {
      // 409: já respondida; 404: a pessoa cancelou a solicitação.
      if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
        setRespostas((r) => ({ ...r, [n.idNotificacao]: "processada" }));
        marcarLida(n, true);
      } else {
        notificar(mensagemErro(error, "Não foi possível responder à solicitação."));
      }
    } finally {
      setRespondendo((s) => alternar(s, n.idNotificacao, false));
    }
  }

  const totalNaoLidas = naoLidas ?? itens.filter((n) => !n.lida).length;
  const naoLidasCarregadas = itens.filter((n) => !n.lida).length;
  const filtrando = filtro !== "todas" || categoria !== "todas";

  const opcoesCategoria: { chave: FiltroCategoria; rotulo: string; total: number; naoLidas: number }[] = [
    { chave: "todas", rotulo: "Todos os assuntos", total: itens.length, naoLidas: naoLidasCarregadas },
    ...categoriasVisiveis.map((c) => ({ chave: c, rotulo: ROTULO_CATEGORIA[c], ...porCategoria[c] })),
  ];

  return (
    <PageShell rightRail={null}>
      <div className="mx-auto w-full max-w-6xl space-y-6">
        {/* Cabeçalho: central de atividade */}
        <header className="nt-hero relative overflow-hidden rounded-[1.75rem] px-5 py-6 text-white shadow-[0_24px_60px_-34px_rgba(23,11,46,0.9)] sm:px-8 sm:py-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-start gap-4">
              <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
                {totalNaoLidas > 0 ? <BellRing size={26} aria-hidden="true" /> : <Bell size={26} aria-hidden="true" />}
                {totalNaoLidas > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-accent-500 px-1.5 text-[11px] font-bold shadow-glow-flare">
                    {totalNaoLidas > 99 ? "99+" : totalNaoLidas}
                  </span>
                )}
              </span>
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-200">
                  <Sparkles size={13} aria-hidden="true" /> Central de atividade
                </p>
                <h1 className="font-display mt-1 text-[1.75rem] font-extrabold leading-tight tracking-[-0.02em] sm:text-[2rem]">Notificações</h1>
                <p className="mt-1 text-[14px] text-white/70" aria-live="polite">
                  {totalNaoLidas > 0
                    ? `Você tem ${totalNaoLidas} notificaç${totalNaoLidas === 1 ? "ão não lida" : "ões não lidas"}.`
                    : "Tudo em dia. Nenhuma notificação pendente."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => buscar(0)}
                disabled={carregando}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-[13px] font-semibold text-white backdrop-blur transition-colors hover:bg-white/20 disabled:opacity-60"
                aria-label="Atualizar notificações"
              >
                {carregando ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
                <span className="hidden sm:inline">Atualizar</span>
              </button>
              <button
                type="button"
                onClick={marcarTodas}
                disabled={marcandoTodas || totalNaoLidas === 0}
                className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[13px] font-bold text-brand-700 shadow-[0_8px_20px_-10px_rgba(0,0,0,0.6)] transition-all hover:bg-brand-50 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {marcandoTodas ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <CheckCheck size={15} aria-hidden="true" />}
                Marcar todas como lidas
              </button>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
            {([
              { rotulo: "Não lidas", valor: totalNaoLidas, destaque: totalNaoLidas > 0 },
              { rotulo: "Recebidas", valor: itens.length, destaque: false },
              { rotulo: "Pendentes", valor: pendentes ?? 0, destaque: !!pendentes, titulo: "Solicitações de conexão pendentes" },
            ] as { rotulo: string; valor: number; destaque: boolean; titulo?: string }[]).map((s) => (
              <div key={s.rotulo} className="rounded-2xl bg-white/[0.07] px-3 py-3 ring-1 ring-white/10 sm:px-4" title={s.titulo}>
                <dt className="text-[10.5px] font-semibold uppercase leading-tight tracking-wide text-white/60 sm:text-[11px]">
                  {s.rotulo}
                  {s.titulo && <span className="hidden sm:inline"> · conexões</span>}
                </dt>
                <dd className={`font-display mt-0.5 text-[1.375rem] font-extrabold tabular-nums ${s.destaque ? "text-accent-200" : "text-white"}`}>
                  {s.valor}
                </dd>
              </div>
            ))}
          </dl>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:gap-6">
          <div className="min-w-0 space-y-5">
            {/* Filtros */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-full border border-ink-100 bg-white p-1 shadow-xs" role="group" aria-label="Filtrar por estado">
                  {(
                    [
                      { id: "todas", rotulo: "Todas", icone: Inbox, total: itens.length },
                      { id: "naoLidas", rotulo: "Não lidas", icone: BellRing, total: naoLidasCarregadas },
                    ] as const
                  ).map(({ id, rotulo, icone: Icone, total }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={filtro === id}
                      onClick={() => setFiltro(id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-bold transition-colors ${
                        filtro === id ? "bg-brand-600 text-white shadow-glow" : "text-ink-500 hover:text-ink-900"
                      }`}
                    >
                      <Icone size={14} aria-hidden="true" /> {rotulo}
                      <span
                        className={`rounded-full px-1.5 text-[11px] tabular-nums ${filtro === id ? "bg-white/20 text-white" : "bg-ink-50 text-ink-500"}`}
                      >
                        {total}
                      </span>
                    </button>
                  ))}
                </div>
                {filtrando && (
                  <button
                    type="button"
                    onClick={() => {
                      setFiltro("todas");
                      setCategoria("todas");
                    }}
                    className="text-[12.5px] font-semibold text-brand-700 hover:underline"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>

              {/* Assuntos (no computador ficam no painel lateral) */}
              <div className="nt-faixa -mx-4 flex gap-2 overflow-x-auto px-4 lg:hidden" role="group" aria-label="Filtrar por assunto">
                {opcoesCategoria.map(({ chave, rotulo, naoLidas: pendentesCategoria }) => {
                  const Icone = ICONE_CATEGORIA[chave];
                  const ativo = categoria === chave;
                  return (
                    <button
                      key={chave}
                      type="button"
                      aria-pressed={ativo}
                      onClick={() => setCategoria(chave)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition-colors ${
                        ativo ? "border-brand-300 bg-brand-50 text-brand-800" : "border-ink-100 bg-white text-ink-600 hover:border-ink-200"
                      }`}
                    >
                      <Icone size={14} aria-hidden="true" />
                      {chave === "todas" ? "Todos" : rotulo}
                      {pendentesCategoria > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-accent-500" aria-label={`${pendentesCategoria} não lidas`} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {erro && (
              <Alerta titulo="Erro ao carregar" onTentarNovamente={() => buscar(itens.length ? pagina + 1 : 0)}>
                {erro}
              </Alerta>
            )}

            {/* Lista */}
            <section aria-label="Lista de notificações" aria-busy={carregando}>
              {carregando && itens.length === 0 ? (
                <ul className="space-y-2.5" aria-label="Carregando notificações">
                  {[0, 1, 2, 3].map((i) => (
                    <li key={i} className="flex gap-4 rounded-2xl border border-ink-100 bg-white p-5">
                      <div className={`${cls.skeleton} h-12 w-12 shrink-0 rounded-[0.9rem]`} />
                      <div className="flex-1 space-y-2.5">
                        <div className={`${cls.skeleton} h-3 w-1/4 rounded-md`} />
                        <div className={`${cls.skeleton} h-4 w-1/2 rounded-md`} />
                        <div className={`${cls.skeleton} h-3 w-3/4 rounded-md`} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : visiveis.length === 0 && !erro ? (
                <div className="rounded-3xl border border-dashed border-ink-200 bg-white/70">
                  <EmptyState
                    icon={filtrando ? CheckCheck : Bell}
                    title={
                      itens.length === 0
                        ? "Nenhuma notificação ainda"
                        : filtro === "naoLidas"
                          ? "Nenhuma notificação não lida aqui"
                          : "Nada neste assunto"
                    }
                    description={
                      itens.length === 0
                        ? "Solicitações de conexão, negociações e avisos da sua conta aparecem aqui."
                        : "Você está em dia com este filtro. Troque o filtro para ver as demais notificações."
                    }
                    action={
                      filtrando && itens.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setFiltro("todas");
                            setCategoria("todas");
                          }}
                          className={cls.btnSecundario}
                        >
                          Ver todas as notificações
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <div className="space-y-6">
                  {grupos.map((g) => (
                    <section key={g.periodo} aria-labelledby={`nt-periodo-${g.periodo}`}>
                      <h2 id={`nt-periodo-${g.periodo}`} className="mb-2.5 flex items-center gap-3">
                        <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-ink-500">{ROTULO_PERIODO[g.periodo]}</span>
                        <span className="h-px flex-1 bg-gradient-to-r from-ink-200 to-transparent" aria-hidden="true" />
                        <span className="text-[11.5px] font-semibold text-ink-400">{g.itens.length}</span>
                      </h2>
                      <ul className="space-y-2.5">
                        {g.itens.map((n) => (
                          <NotificacaoCard
                            key={n.idNotificacao}
                            notificacao={n}
                            resposta={respostas[n.idNotificacao]}
                            ocupado={respondendo.has(n.idNotificacao)}
                            marcando={marcando.has(n.idNotificacao)}
                            onMarcarLida={() => marcarLida(n)}
                            onAceitar={() => responder(n, true)}
                            onRecusar={() => responder(n, false)}
                          />
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </section>

            {!ultima && itens.length > 0 && (
              <div className="flex justify-center">
                <button type="button" onClick={() => buscar(pagina + 1)} disabled={carregando} className={`${cls.btnContorno} !rounded-full`}>
                  {carregando && <Loader2 size={15} className="animate-spin" aria-hidden="true" />} Carregar notificações anteriores
                </button>
              </div>
            )}
          </div>

          {/* Painel lateral: assuntos e atalhos */}
          <aside className={`order-first space-y-4 lg:sticky lg:top-6 lg:order-none lg:mb-0 lg:self-start ${pendentes ? "mb-5" : ""}`}>
            {!!pendentes && pendentes > 0 && (
              <Link
                href="/conexoes?aba=recebidas"
                className="group block overflow-hidden rounded-2xl bg-brand-gradient p-4 text-white shadow-glow-lg transition-transform hover:-translate-y-0.5"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    <Users size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold">
                      {pendentes} solicitaç{pendentes === 1 ? "ão" : "ões"} de conexão pendente{pendentes === 1 ? "" : "s"}
                    </span>
                    <span className="block text-[12.5px] text-white/75">Ver e responder em Conexões</span>
                  </span>
                  <ArrowRight size={16} className="ml-auto shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            )}

            <nav className="hidden rounded-2xl border border-ink-100 bg-white p-2 lg:block" aria-label="Filtrar por assunto">
              <p className="px-3 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-[0.14em] text-ink-400">Por assunto</p>
              <ul className="space-y-0.5">
                {opcoesCategoria.map(({ chave, rotulo, total, naoLidas: pendentesCategoria }) => {
                  const Icone = ICONE_CATEGORIA[chave];
                  const ativo = categoria === chave;
                  return (
                    <li key={chave}>
                      <button
                        type="button"
                        aria-pressed={ativo}
                        onClick={() => setCategoria(chave)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] transition-colors ${
                          ativo ? "bg-brand-50 font-bold text-brand-800" : "font-medium text-ink-600 hover:bg-ink-25"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ativo ? "bg-brand-600 text-white" : "bg-ink-50 text-ink-500"}`}
                        >
                          <Icone size={15} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{rotulo}</span>
                        {pendentesCategoria > 0 ? (
                          <span className="rounded-full bg-accent-500 px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-white">
                            {pendentesCategoria}
                            <span className="sr-only"> não lidas</span>
                          </span>
                        ) : (
                          <span className="text-[12px] tabular-nums text-ink-400">{total}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="hidden rounded-2xl border border-ink-100 bg-gradient-to-br from-brand-50 to-white p-4 lg:block">
              <p className="flex items-center gap-2 text-[13px] font-bold text-ink-900">
                <Sparkles size={15} className="text-brand-600" aria-hidden="true" /> Como funciona
              </p>
              <ul className="mt-2 space-y-1.5 text-[12.5px] leading-5 text-ink-600">
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
                  <span>
                    Cartões com faixa colorida e o selo <strong className="font-semibold text-ink-800">Nova</strong> ainda não foram lidos.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-300" aria-hidden="true" />
                  <span>Abrir o atalho de uma notificação já a marca como lida.</span>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </PageShell>
  );
}
