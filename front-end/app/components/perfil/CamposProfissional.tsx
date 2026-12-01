"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { mensagemErro } from "../../lib/api";
import { formatarDocumento } from "../../lib/validacao";
import {
  AREA_OUTRA_MAX,
  BIOGRAFIA_MAX,
  CamposProfissionalValor,
  ehAreaOutros,
  ErrosProfissional,
  LINKEDIN_MAX,
} from "../../lib/perfil";
import { listarEspecialidades } from "../../services/perfilUsuario.service";
import { Especialidade } from "../../types/PerfilUsuario";
import { cls } from "../ui/estilos";
import Alerta from "../ui/Alerta";
import SeletorAreaAtuacao from "./SeletorAreaAtuacao";

/** Campos controlados do perfil profissional (PerfilUsuario): área de atuação, LinkedIn e CPF/CNPJ. */
export default function CamposProfissional({
  valor,
  onChange,
  erros,
  desabilitado = false,
  prefixoId = "prof",
  documento,
}: {
  valor: CamposProfissionalValor;
  onChange: (v: CamposProfissionalValor) => void;
  erros: ErrosProfissional;
  desabilitado?: boolean;
  prefixoId?: string;
  /** Documento exigido pelo tipo de cadastro: CPF (pessoa física), CNPJ (empresa) ou qualquer um. */
  documento?: "CPF" | "CNPJ";
}) {
  const [especialidades, setEspecialidades] = useState<Especialidade[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroLista, setErroLista] = useState("");
  const areaOutraRef = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErroLista("");
    try {
      const lista = (await listarEspecialidades()) ?? [];
      setEspecialidades([...lista].sort((a, b) => a.nomeEspecialidade.localeCompare(b.nomeEspecialidade, "pt-BR")));
    } catch (error) {
      setErroLista(mensagemErro(error, "Não foi possível carregar as áreas de atuação."));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const set = <K extends keyof CamposProfissionalValor>(campo: K, v: CamposProfissionalValor[K]) =>
    onChange({ ...valor, [campo]: v });

  const id = (c: string) => `${prefixoId}-${c}`;
  const erroDe = (c: keyof CamposProfissionalValor) =>
    erros[c] ? (
      <p id={id(`${c}-erro`)} className="mt-1 text-[13px] text-red-600">
        {erros[c]}
      </p>
    ) : null;

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {erroLista && (
        <Alerta className="md:col-span-2" onTentarNovamente={carregar}>
          {erroLista}
        </Alerta>
      )}

      <div className="md:col-span-2">
        <label htmlFor={id("idEspecialidade")} className={cls.label}>
          Área de atuação
        </label>
        <SeletorAreaAtuacao
          id={id("idEspecialidade")}
          areas={especialidades}
          carregando={carregando}
          idSelecionado={valor.idEspecialidade}
          desabilitado={desabilitado}
          invalido={!!erros.idEspecialidade}
          describedBy={erros.idEspecialidade ? id("idEspecialidade-erro") : id("idEspecialidade-ajuda")}
          onSelecionar={(area, termo) => {
            const outros = ehAreaOutros(area.nomeEspecialidade);
            onChange({
              ...valor,
              idEspecialidade: area.idEspecialidade,
              areaOutros: outros,
              // O que a pessoa digitou na busca sem encontrar vira a sugestão da área.
              areaOutra: outros && !valor.areaOutra.trim() ? termo : valor.areaOutra,
            });
            if (outros) window.requestAnimationFrame(() => areaOutraRef.current?.focus());
          }}
        />
        {erroDe("idEspecialidade") ?? (
          <p id={id("idEspecialidade-ajuda")} className="mt-1 text-[12.5px] text-ink-400">
            Aparece como seu título no perfil e ajuda outras pessoas a encontrarem você em Explorar. Não achou a sua?
            Escolha <strong className="font-semibold text-ink-500">Outros</strong> e escreva.
          </p>
        )}

        {valor.areaOutros && (
          <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
            <label htmlFor={id("areaOutra")} className={cls.label}>
              Qual é a sua área de atuação?
            </label>
            <input
              ref={areaOutraRef}
              id={id("areaOutra")}
              type="text"
              value={valor.areaOutra}
              maxLength={AREA_OUTRA_MAX}
              disabled={desabilitado}
              onChange={(e) => set("areaOutra", e.target.value)}
              placeholder="Ex.: Agronegócio, Direito digital, Gastronomia"
              aria-invalid={!!erros.areaOutra}
              aria-describedby={erros.areaOutra ? id("areaOutra-erro") : id("areaOutra-ajuda")}
              className={`${cls.input} !bg-white`}
            />
            {erroDe("areaOutra") ?? (
              <p id={id("areaOutra-ajuda")} className="mt-1 text-[12.5px] text-ink-400">
                É o que aparece no seu perfil, no lugar de “Outros”.
              </p>
            )}
          </div>
        )}
      </div>

      <div>
        <label htmlFor={id("linkedin")} className={cls.label}>
          LinkedIn <span className="font-normal text-ink-400">(opcional)</span>
        </label>
        <input
          id={id("linkedin")}
          type="url"
          inputMode="url"
          autoComplete="url"
          value={valor.linkedin}
          maxLength={LINKEDIN_MAX}
          disabled={desabilitado}
          onChange={(e) => set("linkedin", e.target.value)}
          placeholder="linkedin.com/in/seu-usuario"
          aria-invalid={!!erros.linkedin}
          aria-describedby={erros.linkedin ? id("linkedin-erro") : id("linkedin-ajuda")}
          className={cls.input}
        />
        {erroDe("linkedin") ?? (
          <p id={id("linkedin-ajuda")} className="mt-1 text-[12.5px] text-ink-400">
            Não é obrigatório. Se preferir, deixe em branco.
          </p>
        )}
      </div>

      <div>
        <label htmlFor={id("identificador")} className={cls.label}>
          {documento === "CNPJ" ? "CNPJ da empresa" : documento === "CPF" ? "CPF" : "CPF ou CNPJ"}
        </label>
        <input
          id={id("identificador")}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={valor.identificador}
          maxLength={documento === "CPF" ? 14 : 18}
          disabled={desabilitado}
          onChange={(e) => set("identificador", e.target.value.replace(/[^\d./-]/g, ""))}
          onBlur={() => set("identificador", formatarDocumento(valor.identificador))}
          placeholder={documento === "CNPJ" ? "00.000.000/0000-00" : documento === "CPF" ? "000.000.000-00" : "Somente números"}
          aria-invalid={!!erros.identificador}
          aria-describedby={erros.identificador ? id("identificador-erro") : id("identificador-ajuda")}
          className={cls.input}
        />
        {erroDe("identificador") ?? (
          <p id={id("identificador-ajuda")} className="mt-1 inline-flex items-center gap-1 text-[12.5px] text-ink-400">
            <Lock size={12} aria-hidden="true" /> Não aparece no seu perfil.
          </p>
        )}
      </div>

      <div className="sm:col-span-2">
        <label htmlFor={id("biografia")} className={cls.label}>
          Sobre você <span className="font-normal text-ink-400">(opcional)</span>
        </label>
        <textarea
          id={id("biografia")}
          value={valor.biografia}
          maxLength={BIOGRAFIA_MAX}
          rows={4}
          disabled={desabilitado}
          onChange={(e) => set("biografia", e.target.value)}
          placeholder="Conte sua experiência, o que você procura e no que pode ajudar."
          aria-invalid={!!erros.biografia}
          className={`${cls.input} resize-y`}
        />
        {erroDe("biografia") ?? (
          <p className="mt-1 text-right text-[12px] text-ink-400">
            {valor.biografia.length}/{BIOGRAFIA_MAX}
          </p>
        )}
      </div>
    </div>
  );
}
