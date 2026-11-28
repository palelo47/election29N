export const DEFAULT_MOCK_PORT: string;
export const DEFAULT_MOCK_SPEED: string;
export const DEFAULT_MOCK_POLL_MS: string;
export const DEFAULT_MOCK_ADMIN_CODE: string;

export interface ParsedMockArgs {
  prod: boolean;
  skipBuild: boolean;
  help: boolean;
  port?: string;
  speed?: string;
  pollMs?: string;
  extraArgs: string[];
}

export function parseMockArgs(argv: string[]): ParsedMockArgs;
export function buildMockEnv(
  baseEnv?: Record<string, string | undefined>,
  options?: { speed?: string; pollMs?: string },
): Record<string, string | undefined>;
