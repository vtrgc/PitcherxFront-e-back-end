"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Inbox, Lock, MessageCirclePlus, Radio, Sparkles, Users } from "lucide-react";
import PageShell, { CarregandoSessao } from "../components/PageShell";
import ListaConversas from "../components/mensagens/ListaConversas";
import PainelConversa from "../components/mensagens/PainelConversa";
import PainelContatos, { linkConversa, rotuloVinculo } from "../components/mensagens/PainelContatos";
import { AvatarPresenca } from "../components/mensagens/Pecas";
import Alerta from "../components/ui/Alerta";
import { cls } from "../components/ui/estilos";
import { useAuth } from "../context/AuthContext";
import { useMensagensNaoLidas } from "../context/MensagensContext";
import { useConversas } from "../hook/useConversas";
import { useContatos } from "../hook/useContatos";
import { ApiError, mensagemErro } from "../lib/api";
import { primeiroNome, textoPresenca } from "../lib/mensagens";
import { buscarConversa, buscarPermissaoMensagem } from "../services/mensagem.service";
import { ContatoMensagem, Conversa, Mensagem, PermissaoMensagem } from "../types/Mensagem";
import "../components/mensagens/mensagens.css";

/**
 * Mensagens privadas (só entre conexões aceitas — o backend confere em todo envio).
 *  - /mensagens                → lista de conversas (+ seguidores para começar uma conversa)
 *  - /mensagens?conversa={id}  → uma conversa
 *  - /mensagens?com={usuario}  → abre a conversa com a pessoa (ou começa uma nova)
 *  - /mensagens?contatos=1     → lista de seguidores e conexões ("Nova conversa")
 * Tudo se atualiza sozinho (consultas curtas) enquanto a aba está visível: mensagens novas,
 * tiques de entregue/lida, "digitando…", online e visto por último.
 */
export default function Mensagens() {
  return (
    <PageShell area="usuario" rightRail={null}>
      <Suspense fallback={<CarregandoSessao />}>
        <MensagensConteudo />
      </Suspense>
    </PageShell>
  );
}

function MensagensConteudo() {
  const router = useRouter();
  const params = useSearchParams();
  const { usuario } = useAuth();
  const { atualizarNaoLidas } = useMensagensNaoLidas();
  const lista = useConversas();
  const { recarregar: recarregarLista, zerarNaoLidas } = lista;

  const conversaId = Number(params.get("conversa")) || null;
  const comId = Number(params.get("com")) || null;
  const [contatosAbertos, setContatosAbertos] = useState(params.get("contatos") === "1");
  const algoAberto = !!conversaId || !!comId;
  // Os contatos aparecem no painel "Nova conversa" e na tela inicial (sem conversa aberta).
  const contatos = useContatos(contatosAbertos || !algoAberto);
  const [tentativa, setTentativa] = useState(0);

  // Conversa aberta por link direto: busca o detalhe (403 para quem não participa).
  const [detalhe, setDetalhe] = useState<{ id: number; conversa?: Conversa; erro?: string } | null>(null);
  useEffect(() => {
    if (!conversaId) return;
    let cancelado = false;
    buscarConversa(conversaId)
      .then((c) => !cancelado && setDetalhe({ id: conversaId, conversa: c }))
      .catch((e) => {
        if (cancelado) return;
        const erro =
          e instanceof ApiError && e.status === 403
            ? "Você não tem acesso a esta conversa."
            : e instanceof ApiError && e.status === 404
              ? "Conversa não encontrada."
              : mensagemErro(e, "Não foi possível abrir a conversa.");
        setDetalhe({ id: conversaId, erro });
      });
    return () => {
      cancelado = true;
    };
  }, [conversaId, tentativa]);

  // Pessoa escolhida no perfil ou nos contatos: abre a conversa existente ou prepara uma nova.
  const [permissao, setPermissao] = useState<{ id: number; dados?: PermissaoMensagem; erro?: string } | null>(null);
  useEffect(() => {
    if (!comId || conversaId) return;
    let cancelado = false;
    buscarPermissaoMensagem(comId)
      .then((p) => {
        if (cancelado) return;
        if (p.conversaId) router.replace(`/mensagens?conversa=${p.conversaId}`);
        else setPermissao({ id: comId, dados: p });
      })
      .catch((e) => !cancelado && setPermissao({ id: comId, erro: mensagemErro(e, "Não foi possível abrir a conversa.") }));
    return () => {
      cancelado = true;
    };
  }, [comId, conversaId, router, tentativa]);

  // A lista é atualizada periodicamente; ela tem a versão mais recente (inclusive se a conexão caiu).
  const daLista = conversaId ? lista.conversas.find((c) => c.idConversa === conversaId) : undefined;
  const detalheAtual = detalhe && detalhe.id === conversaId ? detalhe : null;
  const conversa = daLista ?? detalheAtual?.conversa;
  const permissaoAtual = permissao && permissao.id === comId && !conversaId ? permissao : null;

  const aoLer = useCallback(
    (id: number) => {
      zerarNaoLidas(id);
      atualizarNaoLidas();
    },
    [zerarNaoLidas, atualizarNaoLidas]
  );
  const aoEnviar = useCallback(
    (m: Mensagem) => {
      recarregarLista();
      if (!conversaId) router.replace(`/mensagens?conversa=${m.conversaId}`);
    },
    [recarregarLista, conversaId, router]
  );
  const aoBloquear = useCallback(() => {
    recarregarLista();
    setTentativa((n) => n + 1);
  }, [recarregarLista]);
  const voltar = useCallback(() => router.push("/mensagens"), [router]);
  const recarregarPainel = useCallback(() => setTentativa((n) => n + 1), []);

  if (!usuario) return null;

  let painel: React.ReactNode;
  if (conversaId) {
    if (detalheAtual?.erro && !daLista) {
      painel = <PainelMensagem titulo={detalheAtual.erro} onVoltar={voltar} onTentarNovamente={recarregarPainel} />;
    } else if (!conversa) {
      painel = <PainelCarregando />;
    } else {
      painel = (
        <PainelConversa
          key={`c${conversa.idConversa}-${tentativa}`}
          conversaId={conversa.idConversa}
          participante={conversa.participante}
          podeEnviar={conversa.podeEnviar}
          situacao={conversa.situacao}
          motivo={conversa.motivoBloqueio}
          idUsuario={usuario.idUsuario}
          onVoltar={voltar}
          onRecarregar={recarregarPainel}
          onLida={aoLer}
          onEnviada={aoEnviar}
          onBloqueada={aoBloquear}
          onMudou={recarregarLista}
        />
      );
    }
  } else if (comId) {
    if (permissaoAtual?.erro) {
      painel = <PainelMensagem titulo={permissaoAtual.erro} onVoltar={voltar} onTentarNovamente={recarregarPainel} />;
    } else if (!permissaoAtual?.dados) {
      painel = <PainelCarregando />;
    } else {
      const p = permissaoAtual.dados;
      painel = (
        <PainelConversa
          key={`n${p.usuario.idUsuario}-${tentativa}`}
          conversaId={null}
          participante={p.usuario}
          podeEnviar={p.podeEnviar}
          situacao={p.situacao}
          motivo={p.motivo}
          idUsuario={usuario.idUsuario}
          onVoltar={voltar}
          onRecarregar={recarregarPainel}
          onLida={aoLer}
          onEnviada={aoEnviar}
          onBloqueada={aoBloquear}
          onMudou={recarregarLista}
        />
      );
    }
  } else {
    painel = (
      <BoasVindas
        nome={primeiroNome(usuario.nomeUsuario)}
        totalConversas={lista.carregando ? null : lista.conversas.length}
        conversasNaoLidas={lista.conversas.filter((c) => c.naoLidas > 0).length}
        contatos={contatos.contatos}
        erro={contatos.erro}
        onTentarNovamente={contatos.recarregar}
        onVerTodos={() => setContatosAbertos(true)}
      />
    );
  }

  return (
    <div
      className="grid h-[calc(100dvh-10rem)] min-h-[28rem] overflow-hidden rounded-[1.75rem] border border-ink-100 bg-white shadow-[0_28px_70px_-40px_rgba(23,11,46,0.55)] md:grid-cols-[minmax(18rem,23rem)_1fr] lg:h-[calc(100dvh-4rem)]"
    >
      <div className={`relative min-h-0 border-ink-100 md:border-r ${algoAberto ? "hidden md:block" : "block"}`}>
        {contatosAbertos ? (
          <PainelContatos
            contatos={contatos.contatos}
            erro={contatos.erro}
            onTentarNovamente={contatos.recarregar}
            onVoltar={() => setContatosAbertos(false)}
            onEscolher={() => setContatosAbertos(false)}
          />
        ) : (
          <ListaConversas
            conversas={lista.conversas}
            carregando={lista.carregando}
            erro={lista.erro}
            semConexao={lista.semConexao}
            selecionada={conversaId}
            onTentarNovamente={recarregarLista}
            onNovaMensagem={() => setContatosAbertos(true)}
          />
        )}
      </div>
      <div className={`min-h-0 ${algoAberto ? "block" : "hidden md:block"}`}>{painel}</div>
    </div>
  );
}

/** Tela inicial (nenhuma conversa aberta): seguidores e conexões para começar a conversar. */
function BoasVindas({
  nome,
  totalConversas,
  conversasNaoLidas,
  contatos,
  erro,
  onTentarNovamente,
  onVerTodos,
}: {
  nome: string;
  /** null enquanto a lista de conversas carrega. */
  totalConversas: number | null;
  conversasNaoLidas: number;
  contatos: ContatoMensagem[] | null;
  erro: string;
  onTentarNovamente: () => void;
  onVerTodos: () => void;
}) {
  // Online primeiro, depois quem ainda não tem conversa, depois o resto.
  const destaque = useMemo(
    () =>
      [...(contatos ?? [])]
        .sort((a, b) => Number(b.online) - Number(a.online) || Number(!b.conversaId) - Number(!a.conversaId))
        .slice(0, 8),
    [contatos]
  );
  const total = contatos?.length ?? 0;
  const seguidores = contatos?.filter((c) => c.segueVoce).length ?? 0;
  const online = contatos?.filter((c) => c.online).length ?? 0;

  const numeros = [
    { rotulo: "Conversas", valor: totalConversas, icone: Inbox },
    { rotulo: "Com não lidas", valor: totalConversas === null ? null : conversasNaoLidas, icone: Sparkles },
    { rotulo: "Online agora", valor: contatos === null ? null : online, icone: Radio },
  ];

  return (
    <div className="mx-fundo mx-rolagem flex h-full flex-col items-center overflow-y-auto px-4 py-6 sm:px-8 sm:py-10">
      <div className="my-auto w-full max-w-2xl">
        {/* Abertura */}
        <div className="mx-cabecalho relative overflow-hidden rounded-[1.5rem] p-6 text-white shadow-[0_24px_50px_-30px_rgba(23,11,46,0.9)] sm:p-7">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20" aria-hidden="true">
              <MessageCirclePlus size={26} />
            </span>
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand-200">Mensagens privadas</p>
              <h2 className="font-display mt-0.5 text-[1.375rem] font-extrabold leading-tight tracking-[-0.01em] sm:text-[1.5rem]">
                Olá{nome ? `, ${nome}` : ""}! Vamos tirar ideias do papel?
              </h2>
              <p className="mt-1.5 max-w-md text-[13.5px] leading-5 text-white/70">
                Converse com seus seguidores e conexões: envie mensagens, fotos e reações e acompanhe quando chegam, quando são lidas e quem está
                digitando.
              </p>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-2">
            {numeros.map(({ rotulo, valor, icone: Icone }) => (
              <div key={rotulo} className="rounded-xl bg-white/[0.08] px-3 py-2.5 ring-1 ring-white/10">
                <dt className="flex items-center gap-1.5 truncate text-[10.5px] font-semibold uppercase tracking-wide text-white/60">
                  <Icone size={12} aria-hidden="true" className="shrink-0" /> {rotulo}
                </dt>
                <dd className="font-display mt-0.5 text-[1.25rem] font-extrabold tabular-nums">{valor === null ? "–" : valor}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Contatos */}
        <div className="mt-4 rounded-[1.5rem] border border-ink-100 bg-white/95 p-4 shadow-[0_18px_40px_-30px_rgba(23,11,46,0.45)] backdrop-blur sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink-500">
              Comece por aqui{" "}
              {contatos !== null && <span className="font-semibold normal-case tracking-normal text-ink-400">· {seguidores} seguidores</span>}
            </h3>
            {total > 0 && (
              <button type="button" onClick={onVerTodos} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline">
                Ver todos ({total}) <ArrowRight size={13} aria-hidden="true" />
              </button>
            )}
          </div>
          {erro ? (
            <Alerta onTentarNovamente={onTentarNovamente}>{erro}</Alerta>
          ) : contatos === null ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`${cls.skeleton} h-28 rounded-2xl`} />
              ))}
            </div>
          ) : total === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-brand-200 bg-brand-50/50 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-xs">
                <Users size={20} aria-hidden="true" />
              </span>
              <p className="text-[13px] leading-5 text-ink-600">
                Você ainda não tem conexões aceitas. As mensagens ficam disponíveis com seus seguidores e com quem você segue.{" "}
                <Link href="/explorar" className="font-semibold text-brand-700 hover:underline">
                  Encontrar pessoas
                </Link>
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {destaque.map((c) => (
                <li key={c.idUsuario}>
                  <Link
                    href={linkConversa(c)}
                    className="group flex h-full flex-col items-center gap-1.5 rounded-2xl border border-ink-100 bg-white px-2 py-3.5 text-center transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_14px_28px_-20px_rgba(86,19,190,0.6)]"
                    title={`${c.nomeUsuario} · ${rotuloVinculo(c)}`}
                  >
                    <AvatarPresenca url={c.urlImagemUsuario} nome={c.nomeUsuario} tamanho={48} online={c.online} />
                    <span className="mt-0.5 w-full truncate text-[13px] font-semibold text-ink-900">{primeiroNome(c.nomeUsuario)}</span>
                    <span className={`w-full truncate text-[11px] ${c.online ? "font-semibold text-emerald-700" : "text-ink-400"}`}>
                      {c.online ? "online" : rotuloVinculo(c)}
                    </span>
                    {!c.online && <span className="sr-only">{textoPresenca(c)}</span>}
                    <span className="mt-1 inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                      {c.conversaId ? "Abrir" : "Conversar"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[12px] text-ink-500">
          <Lock size={12} aria-hidden="true" /> Conversas privadas: só os participantes têm acesso.
        </p>
      </div>
    </div>
  );
}

function PainelCarregando() {
  return (
    <div className="mx-fundo flex h-full items-center justify-center" role="status">
      <span className={`${cls.skeleton} h-12 w-12 rounded-2xl`} />
      <span className="sr-only">Carregando conversa…</span>
    </div>
  );
}

function PainelMensagem({ titulo, onVoltar, onTentarNovamente }: { titulo: string; onVoltar: () => void; onTentarNovamente: () => void }) {
  return (
    <div className="flex h-full flex-col justify-center gap-4 p-6">
      <Alerta onTentarNovamente={onTentarNovamente}>{titulo}</Alerta>
      <button type="button" onClick={onVoltar} className={`${cls.btnContorno} self-start !text-[13px]`}>
        Voltar para as conversas
      </button>
    </div>
  );
}
