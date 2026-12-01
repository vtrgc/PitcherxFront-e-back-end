"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clock, FolderUp, IdCard, KeyRound, MailCheck, PartyPopper, ShieldCheck, UserRound } from "lucide-react";
import AuthAlert from "./AuthAlert";
import AuthButton from "./AuthButton";
import EscolhaTipoCadastro from "../identidade/EscolhaTipoCadastro";
import EnvioDocumentos from "../identidade/EnvioDocumentos";
import { ApiError, mensagemErro } from "../../lib/api";
import { TipoCadastro } from "../../lib/documentosIdentidade";
import {
  enviarDocumentosSemLogin,
  etapaPendenteDoErro,
  reenviarCodigoCadastro,
  verificarEmailCadastro,
} from "../../services/usuario.service";

/**
 * Cadastro em etapas, depois do formulário de dados:
 *   1. Dados (feito na tela de cadastro)
 *   2. Confirmar o e-mail com o código de 6 dígitos
 *   3. Documentos (só depois do e-mail confirmado): primeiro a pessoa escolhe se o cadastro é de
 *      pessoa física ou de empresa; depois envia os documentos desse tipo (fotos e/ou PDFs)
 *   4. Aguardar a aprovação da administração (a conta é ativada e chega um e-mail)
 *   5. Informações pessoais: depois da aprovação, o login leva à tela /auth/completar-cadastro
 *      (CPF ou CNPJ, área de atuação e localização) antes do feed
 *
 * Usado pela tela de cadastro (logo depois de criar a conta) e pela tela de login, que retoma
 * a etapa pendente de quem parou no meio. Nada aqui usa sessão: a conta só fica ativa no fim,
 * por isso o e-mail e a senha que a pessoa acabou de digitar ficam só em memória.
 */
export type EtapaFluxo = "email" | "documentos" | "aguardando";

const PASSOS = [
  { chave: "dados", titulo: "Dados", icone: UserRound },
  { chave: "email", titulo: "E-mail", icone: MailCheck },
  { chave: "documentos", titulo: "Documentos", icone: FolderUp },
  { chave: "aguardando", titulo: "Aprovação", icone: ShieldCheck },
  { chave: "informacoes", titulo: "Perfil", icone: IdCard },
] as const;

const TAMANHO_CODIGO = 6;
/** Espera para pedir outro código (evita vários e-mails seguidos). */
const ESPERA_REENVIO_S = 45;

export default function FluxoCadastro({
  email,
  senha,
  etapaInicial,
  retomada = false,
  fotoReprovada = false,
}: {
  email: string;
  senha: string;
  etapaInicial: EtapaFluxo;
  /** Veio do login (a pessoa parou no meio do cadastro). */
  retomada?: boolean;
  /** Os documentos anteriores foram reprovados pela administração. */
  fotoReprovada?: boolean;
}) {
  const [etapa, setEtapa] = useState<EtapaFluxo>(etapaInicial);
  const tituloRef = useRef<HTMLHeadingElement>(null);

  function irPara(proxima: EtapaFluxo) {
    setEtapa(proxima);
    window.requestAnimationFrame(() => tituloRef.current?.focus());
  }

  const indiceAtual = PASSOS.findIndex((p) => p.chave === etapa);

  return (
    <div className="ax-form">
      <ol className="ax-steps" aria-label="Etapas do cadastro">
        {PASSOS.map(({ chave, titulo, icone: Icone }, i) => {
          const feito = i < indiceAtual;
          const atual = i === indiceAtual;
          return (
            <li
              key={chave}
              className={`ax-step${feito ? " ax-step--feito" : ""}${atual ? " ax-step--atual" : ""}`}
              aria-current={atual ? "step" : undefined}
            >
              <span className="ax-step__bola">{feito ? <Check size={15} aria-hidden="true" /> : <Icone size={15} aria-hidden="true" />}</span>
              <span className="ax-step__nome">
                {titulo}
                <span className="sr-only">{feito ? " (concluída)" : atual ? " (etapa atual)" : ""}</span>
              </span>
            </li>
          );
        })}
      </ol>

      {etapa === "email" && (
        <EtapaEmail email={email} retomada={retomada} tituloRef={tituloRef} onConfirmado={() => irPara("documentos")} />
      )}
      {etapa === "documentos" && (
        <EtapaDocumentos
          email={email}
          senha={senha}
          reprovada={fotoReprovada}
          tituloRef={tituloRef}
          onEnviados={() => irPara("aguardando")}
          onPrecisaConfirmarEmail={() => irPara("email")}
        />
      )}
      {etapa === "aguardando" && <EtapaAguardando email={email} tituloRef={tituloRef} onNovosDocumentos={() => irPara("documentos")} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function EtapaEmail({
  email,
  retomada,
  tituloRef,
  onConfirmado,
}: {
  email: string;
  retomada: boolean;
  tituloRef: React.RefObject<HTMLHeadingElement | null>;
  onConfirmado: () => void;
}) {
  const [digitos, setDigitos] = useState<string[]>(() => Array(TAMANHO_CODIGO).fill(""));
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);
  const [espera, setEspera] = useState(retomada ? 0 : ESPERA_REENVIO_S);
  const caixas = useRef<(HTMLInputElement | null)[]>([]);
  const codigo = digitos.join("");

  useEffect(() => {
    if (espera <= 0) return;
    const t = window.setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [espera]);

  useEffect(() => {
    caixas.current[0]?.focus();
  }, []);

  async function confirmar(valor = codigo) {
    if (valor.length !== TAMANHO_CODIGO) {
      setErro(`Digite os ${TAMANHO_CODIGO} dígitos do código enviado para o seu e-mail.`);
      return;
    }
    if (enviando) return;
    setErro("");
    setAviso("");
    setEnviando(true);
    try {
      await verificarEmailCadastro(email, valor);
      onConfirmado();
    } catch (e) {
      const codigoErro = e instanceof ApiError ? String(e.payload?.errorCode ?? "") : "";
      if (codigoErro === "CODIGO_BLOQUEADO" || codigoErro === "CODIGO_EXPIRADO") {
        setBloqueado(true);
        setEspera(0);
      }
      setErro(mensagemErro(e, "Não foi possível confirmar o código. Tente novamente."));
      setDigitos(Array(TAMANHO_CODIGO).fill(""));
      window.requestAnimationFrame(() => caixas.current[0]?.focus());
      setEnviando(false);
    }
  }

  async function pedirNovo() {
    setErro("");
    setAviso("");
    setReenviando(true);
    try {
      await reenviarCodigoCadastro(email);
      setBloqueado(false);
      setDigitos(Array(TAMANHO_CODIGO).fill(""));
      setEspera(ESPERA_REENVIO_S);
      setAviso(`Enviamos um novo código para ${email}. O código anterior deixou de valer.`);
      caixas.current[0]?.focus();
    } catch (e) {
      setErro(mensagemErro(e, "Não foi possível enviar um novo código. Tente novamente."));
    } finally {
      setReenviando(false);
    }
  }

  /** Preenche a partir de uma posição (digitação ou colagem do código inteiro). */
  function preencher(inicio: number, texto: string) {
    const numeros = texto.replace(/\D/g, "");
    if (!numeros) return;
    const novos = [...digitos];
    let pos = inicio;
    for (const n of numeros) {
      if (pos >= TAMANHO_CODIGO) break;
      novos[pos++] = n;
    }
    setDigitos(novos);
    setErro("");
    caixas.current[Math.min(pos, TAMANHO_CODIGO - 1)]?.focus();
    const completo = novos.join("");
    if (completo.length === TAMANHO_CODIGO && !novos.includes("")) confirmar(completo);
  }

  return (
    <>
      <h1 ref={tituloRef} tabIndex={-1} className="ax-title outline-none">
        Confirme seu e-mail
      </h1>
      <p className="ax-lead">
        {retomada ? "Falta pouco! " : ""}Digite o código de {TAMANHO_CODIGO} dígitos que enviamos para{" "}
        <strong className="text-ink-900">{email}</strong>.
      </p>

      <form
        noValidate
        className="ax-fields"
        onSubmit={(e) => {
          e.preventDefault();
          confirmar();
        }}
      >
        {erro && <AuthAlert>{erro}</AuthAlert>}
        {aviso && !erro && <AuthAlert variant="success">{aviso}</AuthAlert>}

        <fieldset className="ax-otp" disabled={bloqueado || enviando}>
          <legend className="ax-label">Código de verificação</legend>
          <div className="ax-otp__caixas">
            {digitos.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  caixas.current[i] = el;
                }}
                className="ax-otp__caixa"
                type="text"
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                pattern="[0-9]*"
                maxLength={TAMANHO_CODIGO}
                aria-label={`Dígito ${i + 1} de ${TAMANHO_CODIGO}`}
                value={d}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "");
                  if (!v) {
                    const novos = [...digitos];
                    novos[i] = "";
                    setDigitos(novos);
                    return;
                  }
                  // Teclados que preenchem o código inteiro (SMS/e-mail) chegam aqui de uma vez.
                  preencher(i, v.length > 1 ? v : v.slice(-1));
                }}
                onPaste={(e) => {
                  e.preventDefault();
                  preencher(i, e.clipboardData.getData("text"));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !digitos[i] && i > 0) {
                    const novos = [...digitos];
                    novos[i - 1] = "";
                    setDigitos(novos);
                    caixas.current[i - 1]?.focus();
                    e.preventDefault();
                  } else if (e.key === "ArrowLeft" && i > 0) {
                    caixas.current[i - 1]?.focus();
                  } else if (e.key === "ArrowRight" && i < TAMANHO_CODIGO - 1) {
                    caixas.current[i + 1]?.focus();
                  }
                }}
                onFocus={(e) => e.target.select()}
              />
            ))}
          </div>
        </fieldset>

        <AuthButton loading={enviando} loadingLabel="Confirmando..." disabled={bloqueado}>
          Confirmar e-mail
        </AuthButton>
      </form>

      <p className="mt-5 text-[13px] leading-5 text-ink-500">
        <KeyRound size={13} className="mr-1 inline align-[-2px]" aria-hidden="true" />
        Não chegou? Confira o spam e as promoções.{" "}
        {espera > 0 ? (
          <span className="tabular-nums">Você pode pedir outro código em {espera}s.</span>
        ) : (
          <button type="button" className="ax-link ax-link--sm" onClick={pedirNovo} disabled={reenviando}>
            {reenviando ? "Enviando…" : "Enviar um novo código"}
          </button>
        )}
      </p>
    </>
  );
}

/**
 * Documentos de identidade. Primeiro a pergunta (pessoa física ou empresa) — nenhum arquivo é
 * pedido antes dela —, depois os documentos daquele tipo.
 */
function EtapaDocumentos({
  email,
  senha,
  reprovada,
  tituloRef,
  onEnviados,
  onPrecisaConfirmarEmail,
}: {
  email: string;
  senha: string;
  reprovada: boolean;
  tituloRef: React.RefObject<HTMLHeadingElement | null>;
  onEnviados: () => void;
  onPrecisaConfirmarEmail: () => void;
}) {
  const [tipo, setTipo] = useState<TipoCadastro | null>(null);
  const [escolhido, setEscolhido] = useState(false);

  function focarTitulo() {
    window.requestAnimationFrame(() => tituloRef.current?.focus());
  }

  if (!escolhido || !tipo) {
    return (
      <>
        <h1 ref={tituloRef} tabIndex={-1} className="ax-title outline-none">
          {reprovada ? "Vamos refazer a verificação" : "Como você vai usar o PitcherX?"}
        </h1>
        <p className="ax-lead">
          {reprovada
            ? "Os documentos anteriores não foram aprovados. Confira o motivo no e-mail que enviamos e escolha o tipo de cadastro para enviar novos."
            : "Para manter a comunidade segura, a administração confere a identidade de cada nova conta. Os documentos pedidos dependem do tipo de cadastro."}
        </p>
        {!reprovada && (
          <div className="mt-5">
            <AuthAlert variant="success">E-mail {email} confirmado.</AuthAlert>
          </div>
        )}
        <div className="mt-5">
          <EscolhaTipoCadastro valor={tipo} onChange={setTipo} />
        </div>
        <div className="mt-5">
          <AuthButton
            disabled={!tipo}
            onClick={() => {
              if (!tipo) return;
              setEscolhido(true);
              focarTitulo();
            }}
          >
            Continuar <ArrowRight size={17} aria-hidden="true" className="ml-1 inline align-[-3px]" />
          </AuthButton>
        </div>
      </>
    );
  }

  return (
    <>
      <h1 ref={tituloRef} tabIndex={-1} className="ax-title outline-none">
        {tipo === "EMPRESA" ? "Documentos da empresa" : "Documento de identificação"}
      </h1>
      <p className="ax-lead">
        {tipo === "EMPRESA"
          ? "Envie os documentos que comprovam a existência e a identidade da empresa. Você pode mandar fotos e PDFs juntos."
          : "Envie fotos nítidas do seu RG ou CNH, sem reflexos e com todas as informações legíveis, ou o documento em PDF."}
      </p>
      <button
        type="button"
        className="ax-link ax-link--sm mt-3 inline-flex items-center gap-1"
        onClick={() => {
          setEscolhido(false);
          focarTitulo();
        }}
      >
        <ArrowLeft size={13} aria-hidden="true" /> Cadastro de {tipo === "EMPRESA" ? "empresa" : "pessoa física"} · trocar
      </button>
      <div className="mt-5">
        <EnvioDocumentos
          tipo={tipo}
          onEnviar={(itens) => enviarDocumentosSemLogin(email, senha, tipo, itens)}
          onEnviado={onEnviados}
          onErro={(e) => {
            // O e-mail ainda não foi confirmado (ex.: retomada antiga): volta para o código.
            if (etapaPendenteDoErro(e) === "EMAIL_NAO_VERIFICADO") onPrecisaConfirmarEmail();
          }}
        />
      </div>
    </>
  );
}

function EtapaAguardando({
  email,
  tituloRef,
  onNovosDocumentos,
}: {
  email: string;
  tituloRef: React.RefObject<HTMLHeadingElement | null>;
  onNovosDocumentos: () => void;
}) {
  return (
    <>
      <span className="ax-celebra" aria-hidden="true">
        <PartyPopper size={26} />
      </span>
      <h1 ref={tituloRef} tabIndex={-1} className="ax-title outline-none">
        Tudo certo por aqui!
      </h1>
      <p className="ax-lead">Recebemos seus dados e seus documentos. Agora é só aguardar a aprovação.</p>

      <ul className="ax-checklist">
        <li className="ax-checklist__item ax-checklist__item--feito">
          <Check size={16} aria-hidden="true" /> Conta criada
        </li>
        <li className="ax-checklist__item ax-checklist__item--feito">
          <Check size={16} aria-hidden="true" /> E-mail confirmado
        </li>
        <li className="ax-checklist__item ax-checklist__item--feito">
          <Check size={16} aria-hidden="true" /> Documentos enviados
        </li>
        <li className="ax-checklist__item">
          <Clock size={16} aria-hidden="true" /> Análise da administração
          <span className="ax-checklist__detalhe">
            Você recebe um e-mail em <strong>{email}</strong> assim que a conta for liberada.
          </span>
        </li>
        <li className="ax-checklist__item ax-checklist__item--depois">
          <IdCard size={16} aria-hidden="true" /> Informações pessoais
          <span className="ax-checklist__detalhe">
            Depois da aprovação, ao entrar, você informa o CPF ou CNPJ, a área de atuação e a localização para liberar a plataforma.
          </span>
        </li>
      </ul>

      <div className="mt-6">
        <Link href="/auth/login?cadastro=1" className="ax-btn inline-flex w-full items-center justify-center">
          Ir para o login
        </Link>
      </div>
      <p className="ax-switch">
        Enviou algum arquivo errado?{" "}
        <button type="button" className="ax-link" onClick={onNovosDocumentos}>
          Enviar os documentos de novo
        </button>
      </p>
    </>
  );
}
