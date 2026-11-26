"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, MessageCirclePlus, Users } from "lucide-react";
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
        contatos={contatos.contatos}
        erro={contatos.erro}
        onTentarNovamente={contatos.recarregar}
        onVerTodos={() => setContatosAbertos(true)}
      />
    );
  }

  return (
    <div
      className={`${cls.card} grid h-[calc(100dvh-10rem)] min-h-[28rem] overflow-hidden shadow-[0_18px_40px_-28px_rgba(21,15,40,0.35)] lg:h-[calc(100dvh-4rem)] md:grid-cols-[minmax(18rem,24rem)_1fr]`}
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
  contatos,
  erro,
  onTentarNovamente,
  onVerTodos,
}: {
  nome: string;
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

  return (
    <div className="mx-fundo flex h-full flex-col items-center justify-center overflow-y-auto px-6 py-8 text-center">
      <div className="w-full max-w-xl rounded-3xl bg-white/90 p-6 shadow-[0_20px_50px_-30px_rgba(21,15,40,0.45)] backdrop-blur sm:p-8">
        <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-glow" aria-hidden="true">
          <MessageCirclePlus size={30} />
        </span>
        <h2 className="font-display text-[1.375rem] font-extrabold tracking-[-0.01em] text-ink-900">Olá{nome ? `, ${nome}` : ""}! Bora conversar?</h2>
        <p className="mx-auto mt-1.5 max-w-sm text-[13.5px] leading-5 text-ink-500">
          Mande mensagens, fotos e reações para seus seguidores e conexões. Você vê quando a mensagem chega, quando é lida e quando a outra pessoa
          está digitando.
        </p>

        <div className="mt-6 text-left">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="text-[13px] font-bold uppercase tracking-wide text-ink-500">
              Seus contatos {contatos !== null && <span className="font-semibold normal-case tracking-normal text-ink-400">· {seguidores} seguidores</span>}
            </h3>
            {total > 0 && (
              <button type="button" onClick={onVerTodos} className="text-[13px] font-semibold text-brand-700 hover:underline">
                Ver todos ({total})
              </button>
            )}
          </div>
          {erro ? (
            <Alerta onTentarNovamente={onTentarNovamente}>{erro}</Alerta>
          ) : contatos === null ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`${cls.skeleton} h-24 rounded-2xl`} />
              ))}
            </div>
          ) : total === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-ink-200 p-4">
              <Users size={22} className="shrink-0 text-ink-400" aria-hidden="true" />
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
                    className="flex h-full flex-col items-center gap-1.5 rounded-2xl border border-ink-100 bg-white px-2 py-3 text-center transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md"
                    title={`${c.nomeUsuario} · ${rotuloVinculo(c)}`}
                  >
                    <AvatarPresenca url={c.urlImagemUsuario} nome={c.nomeUsuario} tamanho={48} online={c.online} />
                    <span className="w-full truncate text-[13px] font-semibold text-ink-900">{primeiroNome(c.nomeUsuario)}</span>
                    <span className={`w-full truncate text-[11px] ${c.online ? "font-semibold text-[#15803D]" : "text-ink-400"}`}>
                      {c.online ? "online" : rotuloVinculo(c)}
                    </span>
                    {!c.online && <span className="sr-only">{textoPresenca(c)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="mt-5 flex items-center gap-1.5 text-[12px] text-ink-500">
        <Lock size={12} aria-hidden="true" /> Conversas privadas: só os participantes têm acesso.
      </p>
    </div>
  );
}

function PainelCarregando() {
  return (
    <div className="mx-fundo flex h-full items-center justify-center" role="status">
      <span className={`${cls.skeleton} h-10 w-10 rounded-full`} />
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
