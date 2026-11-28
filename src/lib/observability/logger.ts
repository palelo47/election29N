export type LogLevel = "info" | "warn" | "error";

export interface LogEntry {
  level: LogLevel;
  event: string;
  ts: string;
  [key: string]: unknown;
}

function emit(level: LogLevel, event: string, context: Record<string, unknown> = {}): void {
  const entry: LogEntry = {
    level,
    event,
    ts: new Date().toISOString(),
    ...context,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export function logInfo(event: string, context?: Record<string, unknown>): void {
  emit("info", event, context);
}

export function logWarn(event: string, context?: Record<string, unknown>): void {
  emit("warn", event, context);
}

export function logError(event: string, context?: Record<string, unknown>): void {
  emit("error", event, context);
}
