"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTema } from "@/components/theme/tema";
import {
  Boton,
  CampoTexto,
  Cargando,
  ContadorReparto,
  EstadoError,
  EstadoVacio,
  FilaEscanos,
  Tarjeta,
} from "@/components/ui";
import { formatNumero } from "@/lib/format";
import { COLOR_OTROS, colorPartido } from "@/lib/partidos/colores";
import {
  LIMITES_PORRA,
  TIPOS_PORRA,
  type ErrorParticipacion,
  type NuevaParticipacion,
  type PorraPublica,
  type RespuestaExtra,
} from "@/lib/porras/types";
import {
  construirPayloadParticipacion,
  formatCierrePorra,
  mapearErrorParticipacion,
  sumarEscanos,
  validarFormularioPorra,
} from "./form-utils";

type EstadoCarga =
  | { estado: "cargando" }
  | { estado: "lista"; porra: PorraPublica }
  | { estado: "no_encontrada" }
  | { estado: "cerrada"; porra?: PorraPublica }
  | { estado: "llena"; porra?: PorraPublica }
  | { estado: "rate_limit"; mensaje: string }
  | { estado: "error"; mensaje: string };

interface PorraPublicFormProps {
  porraId: string;
  /** Permite inyectar una porra local (desarrollo/tests) sin llamar a GET /api/porras/[id]. */
  fixtureInicial?: PorraPublica | null;
  /** Permite desacoplar el envío en modo fixture o tests. */
  onEnviarMock?: (payload: NuevaParticipacion) => Promise<void>;
}

function crearEscanosCero(porra: PorraPublica): Record<string, number> {
  return Object.fromEntries(porra.opciones.map((op) => [op.id, 0]));
}

export function PorraPublicForm({
  porraId,
  fixtureInicial = null,
  onEnviarMock,
}: PorraPublicFormProps) {
  const router = useRouter();
  const tema = useTema();

  const [carga, setCarga] = useState<EstadoCarga>(() => {
    if (!fixtureInicial) return { estado: "cargando" };
    if (!fixtureInicial.aceptaParticipaciones) {
      return { estado: "cerrada", porra: fixtureInicial };
    }
    return { estado: "lista", porra: fixtureInicial };
  });

  const [nombre, setNombre] = useState("");
  const [nota, setNota] = useState("");
  const [escanos, setEscanos] = useState<Record<string, number>>(() =>
    fixtureInicial ? crearEscanosCero(fixtureInicial) : {},
  );
  const [respuestas, setRespuestas] = useState<Record<string, RespuestaExtra>>({});
  const [erroresCampos, setErroresCampos] = useState<Record<string, string>>({});
  const [errorEnvio, setErrorEnvio] = useState<{
    titulo: string;
    mensaje: string;
    reintentar: boolean;
  } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const [intentoCarga, setIntentoCarga] = useState(0);
  const enviandoRef = useRef(false);

  const cargarPorra = useCallback(() => {
    setCarga({ estado: "cargando" });
    setIntentoCarga((n) => n + 1);
  }, []);

  useEffect(() => {
    if (fixtureInicial) return;
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetch(`/api/porras/${encodeURIComponent(porraId)}`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (res.status === 404) {
          setCarga({ estado: "no_encontrada" });
          return;
        }
        if (res.status === 429) {
          setCarga({
            estado: "rate_limit",
            mensaje: "Espera unos segundos antes de volver a cargar esta porra.",
          });
          return;
        }
        if (!res.ok) {
          setCarga({
            estado: "error",
            mensaje: "No se ha podido conectar con el servidor. Inténtalo de nuevo.",
          });
          return;
        }

        const data = (await res.json()) as PorraPublica;
        if (controller.signal.aborted) return;

        if (!data.aceptaParticipaciones) {
          setCarga({ estado: "cerrada", porra: data });
          return;
        }

        setEscanos(crearEscanosCero(data));
        setCarga({ estado: "lista", porra: data });
      } catch {
        if (controller.signal.aborted) return;
        setCarga({
          estado: "error",
          mensaje: "Comprueba tu conexión a internet e inténtalo de nuevo.",
        });
      }
    }

    void load();
    return () => controller.abort();
  }, [fixtureInicial, porraId, intentoCarga]);

  const porraActiva = carga.estado === "lista" ? carga.porra : null;

  const suma = useMemo(
    () => (porraActiva ? sumarEscanos(porraActiva, escanos) : 0),
    [porraActiva, escanos],
  );

  const validacionActual = useMemo(() => {
    if (!porraActiva) return null;
    return validarFormularioPorra(porraActiva, { nombre, nota, escanos, respuestas });
  }, [porraActiva, nombre, nota, escanos, respuestas]);

  const puedeEnviar = Boolean(validacionActual?.valido) && !enviando;

  const limpiarErrorCampo = (clave: string) => {
    setErroresCampos((prev) => {
      if (!(clave in prev)) return prev;
      const next = { ...prev };
      delete next[clave];
      return next;
    });
  };

  const enviarParticipacion = useCallback(async () => {
    if (!porraActiva || enviandoRef.current) return;

    const check = validarFormularioPorra(porraActiva, { nombre, nota, escanos, respuestas });
    if (!check.valido) {
      setErroresCampos(check.errores);
      return;
    }

    enviandoRef.current = true;
    setEnviando(true);
    setErrorEnvio(null);
    setErroresCampos({});

    const payload = construirPayloadParticipacion(porraActiva, {
      nombre,
      nota,
      escanos,
      respuestas,
    });

    // Tras un envío correcto el formulario sigue bloqueado hasta que la navegación a "/" se
    // complete: si se desbloqueara en el `finally`, un segundo clic en ese hueco enviaría otra vez.
    let enviado = false;
    const irAPortada = () => {
      enviado = true;
      router.replace("/");
    };

    try {
      if (onEnviarMock) {
        await onEnviarMock(payload);
        irAPortada();
        return;
      }

      if (fixtureInicial) {
        irAPortada();
        return;
      }

      const res = await fetch(`/api/porras/${encodeURIComponent(porraId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 201 || res.ok) {
        irAPortada();
        return;
      }

      let body: {
        error?: ErrorParticipacion | string;
        mensaje?: string;
        campos?: Record<string, string>;
      } | null = null;
      try {
        body = (await res.json()) as {
          error?: ErrorParticipacion | string;
          mensaje?: string;
          campos?: Record<string, string>;
        };
      } catch {
        body = null;
      }

      const accion = mapearErrorParticipacion(res.status, body);
      switch (accion.tipo) {
        case "no_encontrada":
          setCarga({ estado: "no_encontrada" });
          break;
        case "cerrada":
          setCarga({ estado: "cerrada", porra: porraActiva });
          break;
        case "llena":
          setCarga({ estado: "llena", porra: porraActiva });
          break;
        case "rate_limit":
          setErrorEnvio({
            titulo: "Demasiados intentos seguidos",
            mensaje: accion.mensaje,
            reintentar: false,
          });
          break;
        case "validacion":
          setErroresCampos(accion.campos);
          if (Object.keys(accion.campos).length === 0) {
            setErrorEnvio({
              titulo: "Revisa tu participación",
              mensaje: accion.mensaje,
              reintentar: false,
            });
          }
          break;
        case "red":
          setErrorEnvio({
            titulo: "No se ha podido enviar tu participación",
            mensaje: accion.mensaje,
            reintentar: true,
          });
          break;
      }
    } catch {
      setErrorEnvio({
        titulo: "No se ha podido enviar tu participación",
        mensaje:
          "Ha fallado la conexión. Tus datos siguen en el formulario para que puedas reintentarlo.",
        reintentar: true,
      });
    } finally {
      if (!enviado) {
        enviandoRef.current = false;
        setEnviando(false);
      }
    }
  }, [
    escanos,
    fixtureInicial,
    nombre,
    nota,
    onEnviarMock,
    porraActiva,
    porraId,
    respuestas,
    router,
  ]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void enviarParticipacion();
  };

  if (carga.estado === "cargando") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Cargando etiqueta="Cargando porra…" alto="h-14" />
        <Cargando etiqueta="Cargando datos del formulario…" alto="h-44" />
        <Cargando etiqueta="Cargando opciones de escaños…" alto="h-64" />
      </div>
    );
  }

  if (carga.estado === "no_encontrada") {
    return (
      <div className="mx-auto max-w-lg py-6">
        <EstadoVacio titulo="Esta porra no existe">
          Comprueba que el enlace esté completo o pide a quien la organiza que te lo vuelva a
          enviar.
        </EstadoVacio>
      </div>
    );
  }

  if (carga.estado === "cerrada") {
    return (
      <div className="mx-auto max-w-lg space-y-4 py-6">
        {carga.porra && (
          <header className="space-y-1">
            <p className="text-sm text-ink-muted">Porra · {TIPOS_PORRA[carga.porra.tipo].nombre}</p>
            <h1 className="text-2xl font-bold tracking-tight">{carga.porra.nombre}</h1>
          </header>
        )}
        <EstadoVacio titulo="Esta porra está cerrada">
          Ya no se aceptan nuevas participaciones.
        </EstadoVacio>
        <Link
          href={`/porras/${porraId}/clasificacion`}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-ink px-4 text-sm font-medium text-plane hover:opacity-90"
        >
          Ver la clasificación
        </Link>
      </div>
    );
  }

  if (carga.estado === "llena") {
    return (
      <div className="mx-auto max-w-lg space-y-4 py-6">
        {carga.porra && (
          <header className="space-y-1">
            <p className="text-sm text-ink-muted">Porra · {TIPOS_PORRA[carga.porra.tipo].nombre}</p>
            <h1 className="text-2xl font-bold tracking-tight">{carga.porra.nombre}</h1>
          </header>
        )}
        <EstadoVacio titulo="Esta porra está completa">
          Ha alcanzado el número máximo de participaciones permitidas.
        </EstadoVacio>
      </div>
    );
  }

  if (carga.estado === "rate_limit") {
    return (
      <div className="mx-auto max-w-lg py-6">
        <EstadoError titulo="Demasiados intentos seguidos">{carga.mensaje}</EstadoError>
      </div>
    );
  }

  if (carga.estado === "error") {
    return (
      <div className="mx-auto max-w-lg py-6">
        <EstadoError
          titulo="No se ha podido cargar la porra"
          onReintentar={() => void cargarPorra()}
        >
          {carga.mensaje}
        </EstadoError>
      </div>
    );
  }

  const porra = carga.porra;
  const nombreTipo = TIPOS_PORRA[porra.tipo].nombre;

  return (
    <form onSubmit={handleSubmit} noValidate className="mx-auto max-w-lg space-y-5 pb-36">
      <header className="space-y-1">
        <p className="text-sm text-ink-muted">Porra · {nombreTipo}</p>
        <h1 className="text-2xl font-bold tracking-tight">{porra.nombre}</h1>
        <p className="text-sm text-ink-muted">
          Reparte los {formatNumero(porra.escanosTotales)} escaños del {porra.ambito}. Se cierra a
          las {formatCierrePorra(porra.cierre)}. Después podrás seguir aquí la{" "}
          <Link
            href={`/porras/${porraId}/clasificacion`}
            className="font-medium text-ink underline underline-offset-2"
          >
            clasificación
          </Link>
          .
        </p>
      </header>

      {errorEnvio && (
        <EstadoError
          titulo={errorEnvio.titulo}
          onReintentar={errorEnvio.reintentar ? () => void enviarParticipacion() : undefined}
        >
          {errorEnvio.mensaje}
        </EstadoError>
      )}

      <Tarjeta titulo="Tus datos">
        <div className="space-y-4">
          <CampoTexto
            id="porra-nombre"
            etiqueta="Tu nombre"
            valor={nombre}
            onCambio={(v) => {
              setNombre(v);
              limpiarErrorCampo("nombre");
            }}
            max={LIMITES_PORRA.nombreParticipanteMax}
            autoComplete="name"
            obligatorio
            deshabilitado={enviando}
            error={erroresCampos.nombre}
          />
          <CampoTexto
            id="porra-nota"
            etiqueta="Nota"
            tipo="textarea"
            valor={nota}
            onCambio={(v) => {
              setNota(v);
              limpiarErrorCampo("nota");
            }}
            max={LIMITES_PORRA.notaMax}
            ayuda="Solo la verá quien organiza la porra."
            deshabilitado={enviando}
            error={erroresCampos.nota}
          />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Escaños">
        <div className="divide-y divide-line">
          {porra.opciones.map((opcion) => {
            const color = opcion.colorOficial
              ? colorPartido(opcion.id, opcion.colorOficial, tema)
              : COLOR_OTROS;
            return (
              <FilaEscanos
                key={opcion.id}
                id={opcion.id}
                siglas={opcion.siglas}
                nombre={opcion.nombre}
                color={color}
                valor={escanos[opcion.id] ?? 0}
                max={porra.escanosTotales}
                deshabilitado={enviando}
                onCambio={(valor) => {
                  setEscanos((prev) => ({ ...prev, [opcion.id]: valor }));
                  limpiarErrorCampo("escanos");
                }}
              />
            );
          })}
        </div>
        {erroresCampos.escanos && (
          <p className="mt-3 flex items-center gap-1 text-sm text-critical-ink" role="alert">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-4 shrink-0 text-critical"
              fill="currentColor"
            >
              <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
            </svg>
            {erroresCampos.escanos}
          </p>
        )}
      </Tarjeta>

      {porra.preguntas.length > 0 && (
        <Tarjeta titulo="Preguntas adicionales">
          <div className="space-y-4">
            {porra.preguntas.map((pregunta) => {
              const claveError = `respuestas.${pregunta.id}`;
              const errorPregunta = erroresCampos[claveError];
              const valorActual = respuestas[pregunta.id];

              if (pregunta.tipo === "binaria") {
                return (
                  <fieldset key={pregunta.id} className="space-y-2">
                    <legend className="text-sm font-medium">
                      {pregunta.enunciado}
                      {!pregunta.obligatoria && (
                        <span className="font-normal text-ink-muted"> (opcional)</span>
                      )}
                    </legend>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup">
                      {[
                        { etiqueta: "Sí", valor: true },
                        { etiqueta: "No", valor: false },
                      ].map((op) => {
                        const activo = valorActual === op.valor;
                        return (
                          <button
                            key={op.etiqueta}
                            type="button"
                            role="radio"
                            aria-checked={activo}
                            disabled={enviando}
                            onClick={() => {
                              setRespuestas((prev) => ({ ...prev, [pregunta.id]: op.valor }));
                              limpiarErrorCampo(claveError);
                            }}
                            className={`h-11 rounded-md border text-base font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50 ${
                              activo
                                ? "border-ink bg-ink text-plane"
                                : "border-line bg-surface text-ink hover:bg-surface-2"
                            }`}
                          >
                            {op.etiqueta}
                          </button>
                        );
                      })}
                    </div>
                    {errorPregunta && (
                      <p className="flex items-center gap-1 text-sm text-critical-ink" role="alert">
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          className="size-4 shrink-0 text-critical"
                          fill="currentColor"
                        >
                          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                        </svg>
                        {errorPregunta}
                      </p>
                    )}
                  </fieldset>
                );
              }

              return (
                <CampoTexto
                  key={pregunta.id}
                  id={`pregunta-${pregunta.id}`}
                  etiqueta={pregunta.enunciado}
                  valor={typeof valorActual === "string" ? valorActual : ""}
                  onCambio={(v) => {
                    setRespuestas((prev) => ({ ...prev, [pregunta.id]: v }));
                    limpiarErrorCampo(claveError);
                  }}
                  max={LIMITES_PORRA.respuestaCortaMax}
                  obligatorio={pregunta.obligatoria}
                  deshabilitado={enviando}
                  error={errorPregunta}
                />
              );
            })}
          </div>
        </Tarjeta>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-plane/95 backdrop-blur-sm">
        <div className="mx-auto max-w-lg space-y-3 px-4 py-3">
          <ContadorReparto asignados={suma} total={porra.escanosTotales} />
          <Boton
            type="submit"
            variante="primario"
            anchoCompleto
            cargando={enviando}
            textoCargando="Enviando…"
            disabled={!puedeEnviar}
          >
            Enviar participación
          </Boton>
        </div>
      </div>
    </form>
  );
}
