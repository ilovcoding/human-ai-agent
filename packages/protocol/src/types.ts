import type { AgentMessage } from "@human-ai-agent/core";

export interface AgentEndpoint {
  url: string;
  transport: "http";
  supportsStreaming?: boolean;
}

export interface AgentCard {
  name: string;
  version: string;
  description: string;
  capabilities: string[];
  inputModes: string[];
  outputModes: string[];
  endpoint: AgentEndpoint;
  metadata?: Record<string, unknown>;
}

export interface AgentRunRequest {
  input: string | AgentMessage[];
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

export interface AgentRunResponse {
  runId: string;
  sessionId: string;
  output: string;
  messages: AgentMessage[];
  steps: number;
}

export interface RegistryQuery {
  name?: string;
  capability?: string;
}
