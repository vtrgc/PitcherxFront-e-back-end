"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  ChevronRight,
  Clock,
  Flag,
  Key,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Phone,
  Settings,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import Avatar from "../components/ui/Avatar";
import PageShell from "../components/PageShell";
import Alerta from "../components/ui/Alerta";
import { cls } from "../components/ui/estilos";
import { useFeedback } from "../components/ui/FeedbackProvider";
import { useAuth } from "../context/AuthContext";
import { redefinirSenha, excluirUsuario } from "../services/usuario.service";
import { ApiError, decodificarToken, getToken, mensagemErro } from "../lib/api";
import { useNotificacoes } from "../context/NotificacoesContext";
import { SENHA_MINIMA } from "../lib/validacao";
import { useDadosPerfil } from "../hook/useDadosPerfil";
import CartaoVerificacao from "../components/perfil/CartaoVerificacao";
import CartaoIdentidade from "../components/perfil/CartaoIdentidade";

export default function Configuracoes() {
  const { usuario, logout, isAdmin } = useAuth();
  const { notificar } = useFeedback();
  const { naoLidas } = useNotificacoes();
  // Perfil profissional: traz o CPF/CNPJ usado na verificação de identidade.
  const dadosPerfil = useDadosPerfil(isAdmin ? null : usuario?.idUsuario);
  // Validade da sessão: o JWT do backend expira em 30 dias (campo `exp`).
  const [expiraEm] = useState(() => {
    const exp = decodificarToken(getToken())?.exp;
    return typeof exp === "number" ? new Date(exp * 1000) : null;
  });

  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState("");
  const [erroSenha, setErroSenha] = useState("");
  const [salvandoSenha, setSalvandoSenha] = useState(false);

  const [mostrarExclusao, setMostrarExclusao] = useState(false);
  const [textoConfirmacao, setTextoConfirmacao] = useState("");
  const [erroExclusao, setErroExclusao] = useState("");
  const [excluindo, setExcluindo] = useState(false);

  function limparSenha() {
    setSenhaAtual("");
    setNovaSenha("");
    setConfirmarNovaSenha("");
    setErroSenha("");
  }

  async function alterarSenha(e: React.FormEvent) {
    e.preventDefault();
    if (!usuario || salvandoSenha) return;
    setErroSenha("");

    if (!senhaAtual || !novaSenha || !confirmarNovaSenha) {
      setErroSenha("Preencha todos os campos.");
      return;
    }
    if (novaSenha.length < SENHA_MINIMA) {
      setErroSenha(`A nova senha deve ter pelo menos ${SENHA_MINIMA} caracteres.`);
      return;
    }
    if (novaSenha !== confirmarNovaSenha) {
      setErroSenha("As novas senhas não conferem.");
      return;
    }
    if (novaSenha === senhaAtual) {
      setErroSenha("A nova senha deve ser diferente da atual.");
      return;
    }

    setSalvandoSenha(true);
    try {
      await redefinirSenha(usuario.idUsuario, senhaAtual, novaSenha);
      notificar("Senha alterada com sucesso.", "sucesso");
      limparSenha();
      setMostrarSenha(false);
    } catch (error) {
      setErroSenha(
        error instanceof ApiError && error.status === 400
          ? error.message || "A senha atual está incorreta."
          : mensagemErro(error, "Não foi possível alterar a senha.")
      );
    } finally {
      setSalvandoSenha(false);
    }
  }

  async function excluirConta() {
    if (!usuario || excluindo) return;
    setErroExclusao("");
    if (textoConfirmacao.trim().toUpperCase() !== "EXCLUIR") {
      setErroExclusao('Digite "EXCLUIR" para confirmar.');
      return;
    }
    setExcluindo(true);
    try {
      await excluirUsuario(usuario.idUsuario);
      logout();
    } catch (error) {
      setErroExclusao(
        error instanceof ApiError && error.status >= 500
          ? "Não foi possível excluir a conta. Contas com curtidas, projetos ou outros registros vinculados podem não ser removidas pelo servidor."
          : mensagemErro(error, "Não foi possível excluir a conta.")
      );
      setExcluindo(false);
    }
  }

  const sessaoTexto = expiraEm
    ? `Válida até ${expiraEm.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
    : "Ativa neste navegador";

  const atalhos = [
    { href: "/perfil", icone: UserRound, titulo: "Perfil e foto", descricao: "Como os outros veem você" },
    {
      href: "/notificacoes",
      icone: Bell,
      titulo: "Notificações",
      descricao: "Avisos e novidades",
      badge: naoLidas && naoLidas > 0 ? `${naoLidas} nova${naoLidas === 1 ? "" : "s"}` : null,
    },
    ...(!isAdmin
      ? [
          { href: "/conexoes", icone: Users, titulo: "Conexões", descricao: "Seguidores e solicitações" },
          { href: "/denuncias", icone: Flag, titulo: "Minhas denúncias", descricao: "Acompanhe o andamento" },
        ]
      : []),
  ];

  return (
    <PageShell>
      {/* Cabeçalho */}
      <section className="relative overflow-hidden rounded-3xl bg-brand-gradient px-6 py-7 text-white shadow-[0_18px_40px_-22px_rgba(86,19,190,0.75)] sm:px-8 sm:py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl"
        />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-accent-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-5">
          <Avatar
            url={usuario?.urlImagemUsuario}
            nome={usuario?.nomeUsuario}
            tamanho={72}
            className="rounded-full border-[3px] border-white/80 object-cover shadow-lg"
          />
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-white/70">
              <Settings size={13} aria-hidden="true" /> Configurações
            </p>
            <h1 className="font-display mt-1 truncate text-[1.75rem] font-extrabold leading-tight tracking-[-0.02em]">
              {usuario?.nomeUsuario ?? "Sua conta"}
            </h1>
            <p className="mt-0.5 truncate text-[14px] text-white/80">{usuario?.emailUsuario}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-semibold backdrop-blur">
              <span className={`h-2 w-2 rounded-full ${usuario?.isActive === false ? "bg-amber-300" : "bg-emerald-300"}`} aria-hidden="true" />
              {usuario?.isActive === false ? "Conta inativa" : "Conta ativa"}
            </span>
            {isAdmin && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-semibold backdrop-blur">
                <ShieldCheck size={13} aria-hidden="true" /> Administrador
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-semibold backdrop-blur">
              <Clock size={13} aria-hidden="true" /> {sessaoTexto}
            </span>
          </div>
        </div>
      </section>

      {/* Atalhos */}
      <nav aria-label="Atalhos" className={`grid gap-3 sm:grid-cols-2 ${atalhos.length > 2 ? "xl:grid-cols-4" : ""}`}>
        {atalhos.map(({ href, icone: Icone, titulo, descricao, badge }) => (
          <Link
            key={href}
            href={href}
            className={`${cls.card} group flex items-center gap-3.5 p-4 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_10px_24px_-16px_rgba(107,33,224,0.55)]`}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white">
              <Icone size={20} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[14.5px] font-semibold text-ink-900">
                {titulo}
                {badge && <span className="rounded-full bg-accent-500 px-2 py-0.5 text-[10.5px] font-bold text-white">{badge}</span>}
              </span>
              <span className="block text-[12.5px] leading-snug text-ink-500">{descricao}</span>
            </span>
            <ChevronRight size={17} className="shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden="true" />
          </Link>
        ))}
      </nav>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Dados da conta */}
        <section className={`${cls.card} p-5 sm:p-6`} aria-labelledby="titulo-dados">
          <CabecalhoCartao id="titulo-dados" icone={Mail} titulo="Dados da conta" descricao="Informações usadas para entrar e para contato.">
            {!isAdmin && (
              <Link href="/perfil/editar#basicas" className={`${cls.btnContorno} !px-3 !py-2 !text-[13px]`}>
                <Pencil size={14} aria-hidden="true" /> Editar
              </Link>
            )}
          </CabecalhoCartao>
          <dl className="mt-5 grid gap-3 sm:grid-cols-2">
            <Dado rotulo="Nome" icone={UserRound} valor={usuario?.nomeUsuario ?? "—"} />
            <Dado rotulo="Telefone" icone={Phone} valor={usuario?.telefoneUsuario || "Não informado"} />
            <Dado rotulo="E-mail" icone={Mail} valor={usuario?.emailUsuario ?? "—"} largo />
          </dl>
        </section>

        {/* Segurança */}
        <section className={`${cls.card} p-5 sm:p-6`} aria-labelledby="titulo-seguranca">
          <CabecalhoCartao id="titulo-seguranca" icone={Lock} titulo="Segurança" descricao="Senha de acesso e sessão neste navegador." />

          <div className="mt-5 space-y-3">
            <div className="rounded-xl border border-ink-100 bg-ink-25">
              <button
                type="button"
                onClick={() => setMostrarSenha((v) => !v)}
                aria-expanded={mostrarSenha}
                aria-controls="painel-senha"
                className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-left transition-colors hover:bg-white"
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand-700 shadow-sm">
                    <Key size={17} aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold text-ink-900">Alterar senha</span>
                    <span className="block text-[12.5px] text-ink-500">Mínimo de {SENHA_MINIMA} caracteres</span>
                  </span>
                </span>
                <ChevronRight
                  size={17}
                  className="text-ink-400 transition-transform"
                  style={{ transform: mostrarSenha ? "rotate(90deg)" : "none" }}
                  aria-hidden="true"
                />
              </button>

              {mostrarSenha && (
                <form id="painel-senha" noValidate onSubmit={alterarSenha} className="space-y-4 border-t border-ink-100 px-4 pb-4 pt-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="senhaAtual" className={cls.label}>
                        Senha atual
                      </label>
                      <input
                        id="senhaAtual"
                        type="password"
                        autoComplete="current-password"
                        value={senhaAtual}
                        onChange={(e) => setSenhaAtual(e.target.value)}
                        className={cls.input}
                      />
                    </div>
                    <div>
                      <label htmlFor="novaSenha" className={cls.label}>
                        Nova senha
                      </label>
                      <input
                        id="novaSenha"
                        type="password"
                        autoComplete="new-password"
                        value={novaSenha}
                        onChange={(e) => setNovaSenha(e.target.value)}
                        placeholder={`Mínimo de ${SENHA_MINIMA} caracteres`}
                        className={cls.input}
                      />
                    </div>
                    <div>
                      <label htmlFor="confirmarNovaSenha" className={cls.label}>
                        Confirmar nova senha
                      </label>
                      <input
                        id="confirmarNovaSenha"
                        type="password"
                        autoComplete="new-password"
                        value={confirmarNovaSenha}
                        onChange={(e) => setConfirmarNovaSenha(e.target.value)}
                        className={cls.input}
                      />
                    </div>
                  </div>

                  {erroSenha && <Alerta>{erroSenha}</Alerta>}

                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarSenha(false);
                        limparSenha();
                      }}
                      className={cls.btnSecundario}
                      disabled={salvandoSenha}
                    >
                      Cancelar
                    </button>
                    <button type="submit" className={cls.btnPrimario} disabled={salvandoSenha}>
                      {salvandoSenha && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                      {salvandoSenha ? "Salvando..." : "Alterar senha"}
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-100 bg-ink-25 px-4 py-3.5">
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand-700 shadow-sm">
                  <Clock size={17} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-[14px] font-semibold text-ink-900">Sessão</span>
                  <span className="block text-[12.5px] text-ink-500">{sessaoTexto}</span>
                </span>
              </span>
              <button type="button" onClick={() => logout()} className={`${cls.btnContorno} !px-3 !py-2 !text-[13px]`}>
                <LogOut size={15} aria-hidden="true" /> Sair da conta
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Verificação */}
      {!isAdmin && usuario && (
        <section id="verificacao" className={`${cls.card} scroll-mt-6 p-5 sm:p-6`}>
          <div className="grid gap-6 xl:grid-cols-2 xl:gap-8">
            <CartaoVerificacao
              semMoldura
              email={usuario.emailUsuario}
              ativo={usuario.isActive}
              identificador={dadosPerfil.perfil?.identificador ?? null}
              carregando={dadosPerfil.carregando}
              erroPerfil={!!dadosPerfil.erro}
            />
            <div className="border-t border-ink-100 pt-6 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0">
              <CartaoIdentidade idUsuario={usuario.idUsuario} />
            </div>
          </div>
        </section>
      )}

      {/* Zona de perigo */}
      <section className="rounded-2xl border border-red-200 bg-gradient-to-br from-red-50/80 to-white p-5 sm:p-6" aria-labelledby="titulo-perigo">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <AlertTriangle size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 id="titulo-perigo" className="font-display text-[16px] font-bold text-red-700">
                Zona de perigo
              </h2>
              <p className="mt-0.5 text-[13px] text-ink-600">Excluir a conta remove o seu acesso ao PitcherX. Esta ação é irreversível.</p>
            </div>
          </div>
          {!mostrarExclusao && (
            <button
              type="button"
              onClick={() => setMostrarExclusao(true)}
              aria-expanded={mostrarExclusao}
              aria-controls="painel-exclusao"
              className={cls.btnPerigo}
            >
              <Trash2 size={16} aria-hidden="true" /> Excluir conta
            </button>
          )}
        </div>

        {mostrarExclusao && (
          <div id="painel-exclusao" className="mt-5 space-y-4 rounded-xl border border-red-100 bg-white p-5">
            <p className="text-sm text-ink-600">
              Sua conta será removida do PitcherX. {isAdmin && "Você está usando uma conta de administrador. "}
              Se houver registros vinculados que o servidor não consiga remover, a exclusão será recusada.
            </p>

            <div className="max-w-md">
              <label htmlFor="deleteConfirm" className={cls.label}>
                Digite &quot;EXCLUIR&quot; para confirmar
              </label>
              <input
                id="deleteConfirm"
                type="text"
                autoComplete="off"
                value={textoConfirmacao}
                onChange={(e) => setTextoConfirmacao(e.target.value)}
                className={cls.input}
                placeholder="EXCLUIR"
              />
            </div>

            {erroExclusao && <Alerta>{erroExclusao}</Alerta>}

            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setMostrarExclusao(false);
                  setTextoConfirmacao("");
                  setErroExclusao("");
                }}
                className={cls.btnSecundario}
                disabled={excluindo}
              >
                Cancelar
              </button>
              <button type="button" onClick={excluirConta} className={cls.btnPerigo} disabled={excluindo}>
                {excluindo && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                {excluindo ? "Excluindo..." : "Excluir minha conta"}
              </button>
            </div>
          </div>
        )}
      </section>
    </PageShell>
  );
}

function CabecalhoCartao({
  id,
  icone: Icone,
  titulo,
  descricao,
  children,
}: {
  id: string;
  icone: LucideIcon;
  titulo: string;
  descricao: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <Icone size={19} aria-hidden="true" />
        </span>
        <div>
          <h2 id={id} className="font-display text-[16px] font-bold text-ink-900">
            {titulo}
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-500">{descricao}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function Dado({ rotulo, icone: Icone, valor, largo = false }: { rotulo: string; icone: LucideIcon; valor: string; largo?: boolean }) {
  return (
    <div className={`rounded-xl border border-ink-100 bg-ink-25 px-4 py-3 ${largo ? "sm:col-span-2" : ""}`}>
      <dt className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.08em] text-ink-400">
        <Icone size={12} aria-hidden="true" /> {rotulo}
      </dt>
      <dd className="mt-1 break-all text-[14px] font-medium text-ink-900">{valor}</dd>
    </div>
  );
}
