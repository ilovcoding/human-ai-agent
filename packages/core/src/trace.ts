import type { ToolCall, UsageMetadata } from "./types.js";

export type TraceEventType =
  | "agent:start"
  | "agent:end"
  | "model:start"
  | "model:end"
  | "tool:start"
  | "tool:end"
  | "graph:node:start"
  | "graph:node:end"
  | "eval:case:end"
  | "error";

export interface TraceEvent {
  id: string;
  runId: string;
  sessionId?: string;
  type: TraceEventType;
  timestamp: string;
  durationMs?: number;
  name?: string;
  toolCall?: ToolCall;
  usage?: UsageMetadata;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface TraceSink {
  emit(event: Omit<TraceEvent, "id" | "timestamp">): Promise<void> | void;
}

export class InMemoryTraceSink implements TraceSink {
  readonly events: TraceEvent[] = [];

  emit(event: Omit<TraceEvent, "id" | "timestamp">): void {
    this.events.push({
      id: `trace_${this.events.length + 1}`,
      timestamp: new Date().toISOString(),
      ...event
    });
  }

  clear(): void {
    this.events.length = 0;
  }
}

export class NoopTraceSink implements TraceSink {
  emit(): void {
    // Intentionally empty.
  }
}
