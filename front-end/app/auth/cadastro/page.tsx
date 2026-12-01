"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Mail, Phone, User } from "lucide-react";
import { cadastrarUsuario } from "../../services/usuario.service";
import { useAuth } from "../../context/AuthContext";
import { ApiError, NetworkError } from "../../lib/api";
import { validarCadastro, ErrosCadastro, somenteDigitos } from "../../lib/validacao";
import AuthShell from "../../components/auth/AuthShell";
import AuthField from "../../components/auth/AuthField";
import AuthButton from "../../components/auth/AuthButton";
import AuthAlert from "../../components/auth/AuthAlert";
import FluxoCadastro from "../../components/auth/FluxoCadastro";

/**
 * Cadastro em etapas: 1. dados (aqui) → 2. código do e-mail → 3. tipo de cadastro e documentos →
 * 4. aprovação da administração. As etapas 2 a 4 ficam em FluxoCadastro; quem fechar a página
 * no meio retoma pela tela de login, que leva direto à etapa que falta.
 */
export default function Cadastro() {
  const router = useRouter();
  const { usuario: usuarioLogado, isAuthenticated, isAdmin, isLoading } = useAuth();

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const [erros, setErros] = useState<ErrosCadastro>({});
  const [emailJaCadastrado, setEmailJaCadastrado] = useState(false);
  // Conta criada: segue para as etapas de verificação (e-mail e senha só em memória).
  const [contaCriada, setContaCriada] = useState<{ email: string; senha: string } | null>(null);

  useEffect(() => {
    if (!isLoading && isAuthenticated && !loading && !contaCriada) {
      if (usuarioLogado && (!usuarioLogado.isActive || usuarioLogado.verificado === false))
        router.replace(usuarioLogado.verificado === false ? "/auth/verificar-conta?novo=1" : "/auth/verificar-conta");
      else router.replace(isAdmin ? "/admin" : "/feed");
    }
  }, [isLoading, isAuthenticated, isAdmin, router, loading, usuarioLogado, contaCriada]);

  async function handleCriarConta() {
    const validacao = validarCadastro({ nome, email, senha, confirmarSenha, telefone });
    setErros(validacao);
    setEmailJaCadastrado(false);
    if (Object.keys(validacao).length > 0) {
      setErro("Revise os campos destacados.");
      return;
    }

    setErro("");
    setLoading(true);
    const emailNormalizado = email.trim().toLowerCase();

    try {
      await cadastrarUsuario({
        nomeUsuario: nome.trim(),
        emailUsuario: emailNormalizado,
        senhaUsuario: senha,
        // A coluna telefone_usuario é VARCHAR(13): enviamos só os dígitos, pois
        // "(11) 99999-9999" (15 caracteres) estouraria o limite e o cadastro falharia (500).
        telefoneUsuario: somenteDigitos(telefone) || undefined,
      });
      setContaCriada({ email: emailNormalizado, senha });
    } catch (error) {
      if (error instanceof ApiError && error.status === 400 && /j[aá] existe.*e-?mail/i.test(error.payload?.message ?? "")) {
        setErros({ email: "Este e-mail já está cadastrado." });
        setEmailJaCadastrado(true);
        setErro("");
      } else if (error instanceof ApiError && Object.keys(error.errosDeCampo).length > 0) {
        const campos = error.errosDeCampo;
        setErros({ nome: campos.nomeUsuario, email: campos.emailUsuario, senha: campos.senhaUsuario, telefone: campos.telefoneUsuario });
        setErro("Revise os campos destacados.");
      } else {
        setErro(error instanceof ApiError || error instanceof NetworkError ? error.message : "Não foi possível criar a conta.");
      }
    } finally {
      setLoading(false);
    }
  }

  if (contaCriada) {
    return (
      <AuthShell>
        <FluxoCadastro email={contaCriada.email} senha={contaCriada.senha} etapaInicial="email" />
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="ax-form">
        <h1 className="ax-title">Crie sua conta</h1>
        <p className="ax-lead">Faça parte de uma comunidade onde ideias e pessoas se conectam.</p>

        <form
          noValidate
          className="ax-fields"
          onSubmit={(e) => {
            e.preventDefault();
            if (!loading) handleCriarConta();
          }}
        >
          {erro && <AuthAlert>{erro}</AuthAlert>}
          {emailJaCadastrado && (
            <AuthAlert>
              Já existe uma conta com este e-mail. Se você começou o cadastro e não terminou,{" "}
              <Link href="/auth/login" className="font-semibold underline">
                entre com ela
              </Link>{" "}
              para continuar de onde parou, ou{" "}
              <Link href="/auth/esqueci-senha" className="font-semibold underline">
                recupere a senha
              </Link>
              .
            </AuthAlert>
          )}

          <AuthField
            label="Nome"
            type="text"
            name="nome"
            placeholder="Seu nome"
            autoComplete="name"
            icon={<User size={18} />}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            erro={erros.nome}
            maxLength={120}
          />

          <AuthField
            label="E-mail"
            type="email"
            name="email"
            placeholder="voce@exemplo.com"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="email"
            icon={<Mail size={18} />}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            erro={erros.email}
          />

          <AuthField
            label="Telefone (opcional)"
            type="tel"
            name="telefone"
            placeholder="(11) 99999-9999"
            autoComplete="tel"
            inputMode="tel"
            icon={<Phone size={18} />}
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            erro={erros.telefone}
            maxLength={20}
          />

          <AuthField
            label="Senha"
            type="password"
            name="password"
            placeholder="Mínimo de 6 caracteres, com letras e números"
            autoComplete="new-password"
            icon={<Lock size={18} />}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            erro={erros.senha}
          />

          <AuthField
            label="Confirmar senha"
            type="password"
            name="confirm-password"
            placeholder="Repita a senha"
            autoComplete="new-password"
            icon={<Lock size={18} />}
            value={confirmarSenha}
            onChange={(e) => setConfirmarSenha(e.target.value)}
            erro={erros.confirmarSenha}
          />

          <AuthButton loading={loading} loadingLabel="Criando conta...">
            Criar conta
          </AuthButton>
        </form>

        <p className="mt-4 text-[12.5px] leading-5 text-ink-500">
          Depois, confirme seu e-mail com o código que enviaremos e envie os documentos para a verificação de identidade (pessoa
          física ou empresa).
        </p>

        <p className="ax-switch">
          Já tem uma conta?{" "}
          <Link href="/auth/login" className="ax-link">
            Entrar
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
