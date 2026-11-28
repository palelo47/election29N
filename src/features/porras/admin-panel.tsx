"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTema } from "@/components/theme/tema";
import {
  Boton,
  CampoTexto,
  Cargando,
  EstadoError,
  EstadoVacio,
  Insignia,
  Leyenda,
  Tarjeta,
} from "@/components/ui";
import { formatHora, formatNumero } from "@/lib/format";
import { colorPartido } from "@/lib/partidos/colores";
import {
  CIERRE_POR_DEFECTO,
  LIMITES_PORRA,
  TIPOS_PORRA,
  type Participacion,
  type Porra,
  type PorraResumenAdmin,
  type TipoPorra,
} from "@/lib/porras/types";
import { isoAMadridInput, madridInputAIso } from "./madrid-datetime";
import { SeguirPorra } from "./seguir-porra";

type VistaAdmin =
  | { kind: "listado" }
  | { kind: "crear" }
  | { kind: "editar"; id: string; soloParticipaciones?: boolean }
  | { kind: "seguir"; id: string };

interface DetalleResponse {
  porra: Porra;
  abierta: boolean;
  participantes: number;
  participaciones: Participacion[];
}

function etiquetaParticipantes(n: number): string {
  return `${formatNumero(n)} ${n === 1 ? "participante" : "participantes"}`;
}

export function AdminPanel() {
  const tema = useTema();
  const [estadoSesion, setEstadoSesion] = useState<"cargando" | "anonimo" | "autenticado">(
    "cargando",
  );
  const [codigo, setCodigo] = useState("");
  const [errorLogin, setErrorLogin] = useState<string | undefined>(undefined);
  const [enviandoLogin, setEnviandoLogin] = useState(false);

  const [vista, setVista] = useState<VistaAdmin>({ kind: "listado" });
  const [porras, setPorras] = useState<PorraResumenAdmin[]>([]);
  const [cargandoListado, setCargandoListado] = useState(false);
  const [errorListado, setErrorListado] = useState<string | null>(null);

  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [confirmandoBorradoId, setConfirmandoBorradoId] = useState<string | null>(null);
  const [borrandoId, setBorrandoId] = useState<string | null>(null);

  // Estado del formulario crear/editar + detalle participaciones
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<DetalleResponse | null>(null);

  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoPorra>("espana");
  const [cierreLocal, setCierreLocal] = useState(() => isoAMadridInput(CIERRE_POR_DEFECTO));
  const [cerradaManualmente, setCerradaManualmente] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [errorNombre, setErrorNombre] = useState<string | undefined>(undefined);
  const [guardando, setGuardando] = useState(false);

  const cargarListado = useCallback(async () => {
    setCargandoListado(true);
    setErrorListado(null);
    try {
      const res = await fetch("/api/porras/admin/porras", { cache: "no-store" });
      if (res.status === 401) {
        setEstadoSesion("anonimo");
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { porras: PorraResumenAdmin[] };
      setPorras(data.porras);
    } catch {
      setErrorListado("No se ha podido cargar el listado de porras.");
    } finally {
      setCargandoListado(false);
    }
  }, []);

  const cargarDetalle = useCallback(async (id: string) => {
    setCargandoDetalle(true);
    setErrorDetalle(null);
    setErrorForm(null);
    setErrorNombre(undefined);
    try {
      const res = await fetch(`/api/porras/admin/porras/${id}`, { cache: "no-store" });
      if (res.status === 401) {
        setEstadoSesion("anonimo");
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as DetalleResponse;
      setDetalle(data);
      setNombre(data.porra.nombre);
      setTipo(data.porra.tipo);
      setCierreLocal(isoAMadridInput(data.porra.cierre));
      setCerradaManualmente(data.porra.cerradaManualmente);
    } catch {
      setErrorDetalle("No se han podido cargar los datos de la porra.");
    } finally {
      setCargandoDetalle(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function comprobarSesion() {
      try {
        const res = await fetch("/api/porras/admin/auth", { cache: "no-store" });
        const data = (await res.json()) as { authenticated?: boolean };
        if (!active) return;
        if (data.authenticated) {
          setEstadoSesion("autenticado");
          void cargarListado();
        } else {
          setEstadoSesion("anonimo");
        }
      } catch {
        if (active) setEstadoSesion("anonimo");
      }
    }
    void comprobarSesion();
    return () => {
      active = false;
    };
  }, [cargarListado]);

  async function onSubmitLogin(e: FormEvent) {
    e.preventDefault();
    setErrorLogin(undefined);
    if (!codigo.trim()) {
      setErrorLogin("Introduce el código de acceso.");
      return;
    }
    setEnviandoLogin(true);
    try {
      const res = await fetch("/api/porras/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo }),
      });
      const data = (await res.json()) as { authenticated?: boolean; error?: string };
      if (!res.ok || !data.authenticated) {
        setErrorLogin(data.error ?? "Código incorrecto.");
        return;
      }
      setCodigo("");
      setEstadoSesion("autenticado");
      setVista({ kind: "listado" });
      await cargarListado();
    } catch {
      setErrorLogin("No se ha podido comprobar el código. Inténtalo de nuevo.");
    } finally {
      setEnviandoLogin(false);
    }
  }

  async function onSalir() {
    await fetch("/api/porras/admin/auth", { method: "DELETE" }).catch(() => undefined);
    setEstadoSesion("anonimo");
    setPorras([]);
    setDetalle(null);
    setVista({ kind: "listado" });
  }

  function abrirCrear() {
    setDetalle(null);
    setNombre("");
    setTipo("espana");
    setCierreLocal(isoAMadridInput(CIERRE_POR_DEFECTO));
    setCerradaManualmente(false);
    setErrorForm(null);
    setErrorNombre(undefined);
    setVista({ kind: "crear" });
  }

  const volverAlListado = useCallback(() => {
    setVista({ kind: "listado" });
    void cargarListado();
  }, [cargarListado]);

  const sesionCaducada = useCallback(() => {
    setEstadoSesion("anonimo");
    setVista({ kind: "listado" });
  }, []);

  function abrirEditar(id: string, soloParticipaciones = false) {
    setVista({ kind: "editar", id, soloParticipaciones });
    void cargarDetalle(id);
  }

  async function copiarEnlace(id: string) {
    const url = `${window.location.origin}/porras/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiadoId(id);
      window.setTimeout(() => {
        setCopiadoId((prev) => (prev === id ? null : prev));
      }, 2_000);
    } catch {
      setErrorListado(`No se pudo copiar automáticamente. Enlace: ${url}`);
    }
  }

  async function confirmarBorrado(id: string) {
    setBorrandoId(id);
    setErrorListado(null);
    try {
      const res = await fetch(`/api/porras/admin/porras/${id}`, { method: "DELETE" });
      if (res.status === 401) {
        setEstadoSesion("anonimo");
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      setConfirmandoBorradoId(null);
      setPorras((prev) => prev.filter((p) => p.id !== id));
    } catch {
      setErrorListado("No se pudo eliminar la porra. Inténtalo de nuevo.");
    } finally {
      setBorrandoId(null);
    }
  }

  async function onGuardarPorra(e: FormEvent) {
    e.preventDefault();
    setErrorForm(null);
    setErrorNombre(undefined);

    const nombreLimpio = nombre.trim();
    if (nombreLimpio.length < 2) {
      setErrorNombre("El nombre debe tener al menos 2 caracteres.");
      return;
    }

    const cierreIso = madridInputAIso(cierreLocal);
    if (!cierreIso) {
      setErrorForm("La fecha de cierre no es válida.");
      return;
    }

    setGuardando(true);
    try {
      const isEdit = vista.kind === "editar";
      const url = isEdit ? `/api/porras/admin/porras/${vista.id}` : "/api/porras/admin/porras";
      const method = isEdit ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        nombre: nombreLimpio,
        cierre: cierreIso,
      };
      if (!isEdit || (detalle && detalle.participantes === 0)) {
        payload.tipo = tipo;
      }
      if (isEdit) {
        payload.cerradaManualmente = cerradaManualmente;
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setEstadoSesion("anonimo");
        return;
      }
      const data = (await res.json()) as {
        error?: string;
        campos?: Record<string, string>;
      };
      if (!res.ok) {
        if (data.campos?.nombre) setErrorNombre(data.campos.nombre);
        else setErrorForm(data.error ?? "No se pudieron guardar los cambios.");
        return;
      }

      setVista({ kind: "listado" });
      await cargarListado();
    } catch {
      setErrorForm("Error de conexión al guardar la porra.");
    } finally {
      setGuardando(false);
    }
  }

  if (estadoSesion === "cargando") {
    return (
      <section className="mx-auto max-w-lg space-y-4">
        <Cargando etiqueta="Comprobando sesión de administración…" alto="h-44" />
      </section>
    );
  }

  if (estadoSesion === "anonimo") {
    return (
      <section className="mx-auto max-w-md space-y-5 py-4">
        <h1 className="text-2xl font-bold tracking-tight">Administración de porras</h1>
        <Tarjeta>
          <form onSubmit={onSubmitLogin} className="space-y-4" noValidate>
            <CampoTexto
              id="admin-codigo"
              etiqueta="Código de acceso"
              tipo="password"
              valor={codigo}
              onCambio={setCodigo}
              obligatorio
              autoComplete="current-password"
              error={errorLogin}
            />
            <Boton
              type="submit"
              variante="primario"
              anchoCompleto
              cargando={enviandoLogin}
              textoCargando="Comprobando…"
            >
              Entrar
            </Boton>
          </form>
        </Tarjeta>
      </section>
    );
  }

  if (vista.kind === "seguir") {
    return (
      <SeguirPorra
        key={vista.id}
        id={vista.id}
        onVolver={volverAlListado}
        onNoAutorizado={sesionCaducada}
      />
    );
  }

  if (vista.kind === "crear" || vista.kind === "editar") {
    const isEdit = vista.kind === "editar";
    const tipoBloqueado = isEdit && (detalle?.participantes ?? 0) > 0;
    const defDetalle = detalle ? TIPOS_PORRA[detalle.porra.tipo] : null;

    return (
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">
            {isEdit ? "Editar porra" : "Nueva porra"}
          </h1>
          <Boton variante="fantasma" tamano="sm" onClick={() => setVista({ kind: "listado" })}>
            Volver al listado
          </Boton>
        </div>

        {isEdit && cargandoDetalle ? (
          <Cargando etiqueta="Cargando porra…" alto="h-56" />
        ) : isEdit && errorDetalle ? (
          <EstadoError titulo={errorDetalle} onReintentar={() => void cargarDetalle(vista.id)} />
        ) : (
          <>
            <Tarjeta titulo="Datos">
              <form onSubmit={onGuardarPorra} className="space-y-5" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <CampoTexto
                    id="porra-nombre"
                    etiqueta="Nombre"
                    valor={nombre}
                    onCambio={setNombre}
                    max={LIMITES_PORRA.nombrePorraMax}
                    obligatorio
                    placeholder="Porra de la oficina"
                    error={errorNombre}
                  />

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="porra-cierre" className="text-sm font-medium">
                      Cierre (hora de Madrid)
                    </label>
                    <input
                      id="porra-cierre"
                      type="datetime-local"
                      value={cierreLocal}
                      onChange={(e) => setCierreLocal(e.target.value)}
                      className="w-full rounded-md border border-line bg-surface px-3 py-2.5 text-base text-ink tabular-nums"
                    />
                    <p className="text-sm text-ink-muted">
                      Por defecto, las 20:00 del 29 de noviembre.
                    </p>
                  </div>
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Tipo</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(["espana", "catalunya"] as const).map((key) => {
                      const def = TIPOS_PORRA[key];
                      const seleccionado = tipo === key;
                      return (
                        <label
                          key={key}
                          className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                            seleccionado ? "border-ink bg-surface" : "border-line bg-surface"
                          } ${tipoBloqueado ? "cursor-not-allowed opacity-60" : "hover:bg-surface-2"}`}
                        >
                          <input
                            type="radio"
                            name="tipo-porra"
                            value={key}
                            checked={seleccionado}
                            disabled={tipoBloqueado}
                            onChange={() => setTipo(key)}
                            className="mt-1 size-4 accent-ink"
                          />
                          <span className="min-w-0 space-y-0.5">
                            <span className="block text-sm font-semibold">
                              {def.nombre} · {formatNumero(def.escanosTotales)} escaños
                            </span>
                            <span className="block text-xs text-ink-muted">
                              {def.opciones.map((o) => o.siglas).join(" · ")}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {isEdit && (
                    <p className="text-sm text-ink-muted">
                      No se puede cambiar el tipo cuando ya hay participaciones.
                    </p>
                  )}
                </fieldset>

                {isEdit && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={cerradaManualmente}
                      onChange={(e) => setCerradaManualmente(e.target.checked)}
                      className="size-4 accent-ink"
                    />
                    <span>Cerrar porra manualmente (no acepta más participaciones)</span>
                  </label>
                )}

                {errorForm && <EstadoError titulo={errorForm} />}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Boton
                    variante="fantasma"
                    onClick={() => setVista({ kind: "listado" })}
                    disabled={guardando}
                  >
                    Cancelar
                  </Boton>
                  <Boton
                    type="submit"
                    variante="primario"
                    cargando={guardando}
                    textoCargando="Guardando…"
                  >
                    Guardar
                  </Boton>
                </div>
              </form>
            </Tarjeta>

            {isEdit && detalle && defDetalle && (
              <Tarjeta
                titulo="Participaciones"
                extra={etiquetaParticipantes(detalle.participantes)}
              >
                {detalle.participaciones.length === 0 ? (
                  <EstadoVacio titulo="Todavía no hay participaciones">
                    Comparte el enlace de la porra para recibir apuestas.
                  </EstadoVacio>
                ) : (
                  <ul className="divide-y divide-line">
                    {detalle.participaciones.map((p) => (
                      <li key={p.id} className="space-y-2 py-3.5 first:pt-0 last:pb-0">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-semibold">{p.nombre}</span>
                          <span className="text-sm text-ink-muted tabular-nums">
                            {formatHora(p.creadaEn)}
                          </span>
                        </div>
                        {p.nota && <p className="text-sm text-ink-muted">«{p.nota}»</p>}
                        <Leyenda
                          titulo={`Escaños de ${p.nombre}`}
                          elementos={defDetalle.opciones.map((op) => ({
                            id: op.id,
                            etiqueta: op.siglas,
                            color: colorPartido(op.id, op.colorOficial, tema),
                            valor: formatNumero(p.escanos[op.id] ?? 0),
                          }))}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </Tarjeta>
            )}
          </>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Porras</h1>
        <div className="flex items-center gap-2">
          <Boton variante="fantasma" onClick={() => void onSalir()}>
            Salir
          </Boton>
          <Boton variante="primario" onClick={abrirCrear}>
            Nueva porra
          </Boton>
        </div>
      </div>

      {errorListado && (
        <EstadoError titulo={errorListado} onReintentar={() => void cargarListado()} />
      )}

      {cargandoListado ? (
        <div className="space-y-3">
          <Cargando etiqueta="Cargando porras…" alto="h-24" />
          <Cargando etiqueta="Cargando porras…" alto="h-24" />
        </div>
      ) : porras.length === 0 ? (
        <EstadoVacio titulo="Todavía no hay porras">
          Crea la primera porra con el botón «Nueva porra» y comparte su enlace.
        </EstadoVacio>
      ) : (
        <ul className="space-y-3">
          {porras.map((porra) => {
            const def = TIPOS_PORRA[porra.tipo];
            const confirmando = confirmandoBorradoId === porra.id;
            return (
              <li key={porra.id} className="rounded-xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <p className="truncate text-base font-semibold">{porra.nombre}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Insignia tono="neutro">
                        {def.nombre} · {formatNumero(def.escanosTotales)}
                      </Insignia>
                      {porra.finalizada ? (
                        <Insignia tono="bien">Finalizada</Insignia>
                      ) : (
                        <Insignia tono={porra.abierta ? "bien" : "neutro"}>
                          {porra.abierta ? "Abierta" : "Cerrada"}
                        </Insignia>
                      )}
                      <span className="text-sm text-ink-muted tabular-nums">
                        {etiquetaParticipantes(porra.participantes)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => setVista({ kind: "seguir", id: porra.id })}
                    >
                      {porra.finalizada ? "Resultados" : "Seguir"}
                    </Boton>
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => void copiarEnlace(porra.id)}
                    >
                      {copiadoId === porra.id ? "Enlace copiado" : "Copiar enlace"}
                    </Boton>
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => abrirEditar(porra.id, true)}
                    >
                      Participaciones
                    </Boton>
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => abrirEditar(porra.id, false)}
                    >
                      Editar
                    </Boton>
                    <Boton
                      variante="peligro"
                      tamano="sm"
                      onClick={() => setConfirmandoBorradoId(porra.id)}
                    >
                      Eliminar
                    </Boton>
                  </div>
                </div>

                {confirmando && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-sm">
                    <p className="text-ink">
                      ¿Eliminar la porra y sus {etiquetaParticipantes(porra.participantes)}?
                    </p>
                    <div className="flex items-center gap-2">
                      <Boton
                        variante="fantasma"
                        tamano="sm"
                        onClick={() => setConfirmandoBorradoId(null)}
                        disabled={borrandoId === porra.id}
                      >
                        Cancelar
                      </Boton>
                      <Boton
                        variante="peligro"
                        tamano="sm"
                        cargando={borrandoId === porra.id}
                        textoCargando="Eliminando…"
                        onClick={() => void confirmarBorrado(porra.id)}
                      >
                        Eliminar
                      </Boton>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
