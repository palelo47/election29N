import {
  CIERRE_POR_DEFECTO,
  TIPOS_PORRA,
  type PorraPublica,
  type TipoPorra,
} from "@/lib/porras/types";

function buildFixture(
  id: string,
  nombre: string,
  tipo: TipoPorra,
  opts: Partial<Pick<PorraPublica, "cierre" | "aceptaParticipaciones" | "preguntas">> = {},
): PorraPublica {
  const def = TIPOS_PORRA[tipo];
  return {
    id,
    nombre,
    tipo,
    ambito: def.ambito,
    escanosTotales: def.escanosTotales,
    opciones: def.opciones.map(({ id: opId, siglas, nombre: opNombre, colorOficial }) => ({
      id: opId,
      siglas,
      nombre: opNombre,
      colorOficial,
    })),
    preguntas: opts.preguntas ?? [],
    cierre: opts.cierre ?? CIERRE_POR_DEFECTO,
    aceptaParticipaciones: opts.aceptaParticipaciones ?? true,
  };
}

export const FIXTURE_PORRA_ESPANA: PorraPublica = buildFixture(
  "11111111-1111-4111-8111-111111111111",
  "Porra de la oficina",
  "espana",
);

export const FIXTURE_PORRA_CATALUNYA: PorraPublica = buildFixture(
  "22222222-2222-4222-8222-222222222222",
  "Porra del grup",
  "catalunya",
);

export const FIXTURE_PORRA_CERRADA: PorraPublica = buildFixture(
  "33333333-3333-4333-8333-333333333333",
  "Porra cerrada de prueba",
  "espana",
  { aceptaParticipaciones: false },
);

export const FIXTURE_PORRA_CON_PREGUNTAS: PorraPublica = buildFixture(
  "44444444-4444-4444-8444-444444444444",
  "Porra con preguntas extra",
  "catalunya",
  {
    preguntas: [
      {
        id: "habra_mayoria",
        tipo: "binaria",
        enunciado: "¿Habrá mayoría absoluta sin abstenciones?",
        obligatoria: true,
      },
      {
        id: "sorpresa",
        tipo: "corta",
        enunciado: "¿Qué partido dará la sorpresa?",
        obligatoria: false,
      },
    ],
  },
);

const FIXTURES: Record<string, PorraPublica> = {
  espana: FIXTURE_PORRA_ESPANA,
  catalunya: FIXTURE_PORRA_CATALUNYA,
  cerrada: FIXTURE_PORRA_CERRADA,
  preguntas: FIXTURE_PORRA_CON_PREGUNTAS,
};

/** Devuelve una porra local de prueba (solo para desarrollo y tests desacoplados del backend). */
export function getPorraFixture(clave: string | null | undefined): PorraPublica | null {
  if (!clave) return null;
  return FIXTURES[clave.toLowerCase()] ?? null;
}
