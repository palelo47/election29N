import type { z } from "zod";
import type { Eleccion } from "@/lib/electoral";
import {
  rawPartidosColorAgrupSchema,
  rawScopeDataResponseSchema,
  rawWebConfigSchema,
  type RawPartidosColorAgrup,
  type RawScopeDataResponse,
  type RawWebConfig,
} from "./schemas";
import { ELECCION_A_CODIGO, ESPANA_SCOPE_ID } from "./types";

const DEFAULT_OFFICIAL_API_BASE = "https://resultados.29neleccionesgenerales.es";
const DEFAULT_TIMEOUT_MS = 8_000;
/**
 * El CloudFront de la web oficial filtra por User-Agent: responde 403 al de Node («node»), a
 * curl y a algunos genéricos, y la ingesta se quedaría sin datos. Se manda uno de navegador
 * (cambiable con OFFICIAL_API_USER_AGENT) y, si aun así da 403, se reintenta una vez con el de
 * un Chrome de escritorio.
 */
export const DEFAULT_OFFICIAL_USER_AGENT = "Mozilla/5.0 (compatible; ElectionNight29N/1.0)";
export const FALLBACK_OFFICIAL_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

function getUserAgents(): string[] {
  const principal = process.env.OFFICIAL_API_USER_AGENT?.trim() || DEFAULT_OFFICIAL_USER_AGENT;
  return principal === FALLBACK_OFFICIAL_USER_AGENT
    ? [principal]
    : [principal, FALLBACK_OFFICIAL_USER_AGENT];
}

export class SourceFetchError extends Error {
  readonly status?: number;
  readonly url: string;

  constructor(message: string, url: string, status?: number) {
    super(message);
    this.name = "SourceFetchError";
    this.url = url;
    this.status = status;
  }
}

export class SourceValidationError extends Error {
  readonly url: string;
  readonly details: string;

  constructor(message: string, url: string, details: string) {
    super(message);
    this.name = "SourceValidationError";
    this.url = url;
    this.details = details;
  }
}

export interface OfficialClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /**
   * Cookie `aws-waf-token` del desafío anti-bots de AWS WAF. Desde las 21:00 del 29N la web
   * oficial responde `202` vacío (`x-amzn-waf-action: challenge`) a quien no la trae; solo la
   * genera un navegador (`scripts/waf-proxy.mjs` la saca con Chromium y la deja en Redis).
   */
  wafToken?: string | null;
}

/** El desafío de AWS WAF: `202` sin cuerpo o la cabecera `x-amzn-waf-action`. */
export function esDesafioWaf(response: Response): boolean {
  return response.status === 202 || response.headers.get("x-amzn-waf-action") !== null;
}

function getBaseUrl(override?: string): string {
  const configured = override ?? process.env.OFFICIAL_API_BASE_URL ?? DEFAULT_OFFICIAL_API_BASE;
  return configured.replace(/\/+$/, "");
}

async function fetchValidatedJson<TSchema extends z.ZodType>(
  url: string,
  schema: TSchema,
  options: OfficialClientOptions = {},
): Promise<z.infer<TSchema>> {
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const wafToken = options.wafToken ?? process.env.OFFICIAL_API_WAF_TOKEN?.trim() ?? null;

  let response: Response | undefined;
  for (const userAgent of getUserAgents()) {
    try {
      response = await fetchFn(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": userAgent,
          ...(wafToken ? { Cookie: `aws-waf-token=${wafToken}` } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new SourceFetchError(`No se pudo conectar con la fuente oficial: ${reason}`, url);
    }
    if (response.status !== 403) break;
  }
  if (!response) {
    throw new SourceFetchError("No se pudo conectar con la fuente oficial", url);
  }

  if (esDesafioWaf(response)) {
    throw new SourceFetchError(
      wafToken
        ? "La fuente oficial pide el desafío anti-bots (AWS WAF): el aws-waf-token no vale"
        : "La fuente oficial pide el desafío anti-bots (AWS WAF): falta un aws-waf-token",
      url,
      response.status,
    );
  }

  if (!response.ok) {
    throw new SourceFetchError(
      `La fuente oficial devolvió HTTP ${response.status}`,
      url,
      response.status,
    );
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new SourceValidationError("La fuente oficial devolvió un JSON inválido", url, reason);
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new SourceValidationError(
      "La fuente oficial devolvió un formato inesperado",
      url,
      parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "),
    );
  }

  return parsed.data;
}

export async function fetchWebConfig(options: OfficialClientOptions = {}): Promise<RawWebConfig> {
  const url = `${getBaseUrl(options.baseUrl)}/backend-difu/web/getConfig`;
  return fetchValidatedJson(url, rawWebConfigSchema, options);
}

export async function fetchPartidosColorAgrup(
  options: OfficialClientOptions = {},
): Promise<RawPartidosColorAgrup> {
  const url = `${getBaseUrl(options.baseUrl)}/backend-difu/nomenclator/getPartidosColorAgrup`;
  return fetchValidatedJson(url, rawPartidosColorAgrupSchema, options);
}

/**
 * Descarga el escrutinio nacional con sus 52 provincias (nivel hijos 30).
 */
export async function fetchResumenOficial(
  eleccion: Eleccion = "congreso",
  options: OfficialClientOptions = {},
): Promise<RawScopeDataResponse> {
  const codigo = ELECCION_A_CODIGO[eleccion];
  const order = eleccion === "congreso" ? 1 : 2;
  const url = `${getBaseUrl(options.baseUrl)}/backend-difu/scope/data/getScopeData/${ESPANA_SCOPE_ID}/${order}/${codigo}/1/1/30`;
  return fetchValidatedJson(url, rawScopeDataResponseSchema, options);
}

/**
 * Descarga el escrutinio de una provincia/circunscripción con sus municipios (nivel hijos 90).
 */
export async function fetchDetalleAmbitoOficial(
  scopeId: string,
  eleccion: Eleccion = "congreso",
  options: OfficialClientOptions = {},
): Promise<RawScopeDataResponse> {
  if (!/^[a-f0-9]{16,32}$/i.test(scopeId)) {
    throw new SourceValidationError(
      `Identificador de ámbito no válido: ${scopeId}`,
      scopeId,
      "scopeId debe ser hexadecimal",
    );
  }
  const codigo = ELECCION_A_CODIGO[eleccion];
  const order = eleccion === "congreso" ? 1 : 2;
  const url = `${getBaseUrl(options.baseUrl)}/backend-difu/scope/data/getScopeData/${scopeId}/${order}/${codigo}/1/1/90`;
  return fetchValidatedJson(url, rawScopeDataResponseSchema, options);
}
