import type { AgentMessage, JsonObject, ToolCall, UsageMetadata } from "./types.js";
import type { ToolDefinition } from "./tool.js";

export interface ModelRequest {
  messages: AgentMessage[];
  tools?: ToolDefinition[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  metadata?: Record<string, unknown>;
}

export interface ModelResponse {
  message: AgentMessage;
  toolCalls?: ToolCall[];
  usage?: UsageMetadata;
  raw?: unknown;
}

export type ModelStreamEvent =
  | { type: "content_delta"; delta: string }
  | { type: "tool_call"; toolCall: ToolCall }
  | { type: "done"; response: ModelResponse };

export interface ModelProvider {
  name: string;
  generate(request: ModelRequest): Promise<ModelResponse>;
  stream?(request: ModelRequest): AsyncIterable<ModelStreamEvent>;
}

export interface OpenAICompatibleModelProviderOptions {
  apiKey?: string;
  baseUrl?: string;
  model: string;
  name?: string;
  defaultHeaders?: Record<string, string>;
}

type OpenAIMessage = {
  role: string;
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
};

export class OpenAICompatibleModelProvider implements ModelProvider {
  readonly name: string;
  readonly #apiKey?: string;
  readonly #baseUrl: string;
  readonly #model: string;
  readonly #defaultHeaders: Record<string, string>;

  constructor(options: OpenAICompatibleModelProviderOptions) {
    this.name = options.name ?? "openai-compatible";
    this.#apiKey = options.apiKey;
    this.#baseUrl = options.baseUrl ?? "https://api.openai.com/v1";
    this.#model = options.model;
    this.#defaultHeaders = options.defaultHeaders ?? {};
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      ...this.#defaultHeaders
    };
    if (this.#apiKey) {
      headers.authorization = `Bearer ${this.#apiKey}`;
    }

    const response = await fetch(`${this.#baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: this.#model,
        messages: request.messages.map(toOpenAIMessage),
        tools: request.tools?.map((tool) => ({
          type: "function",
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.inputSchema
          }
        })),
        temperature: request.temperature,
        max_tokens: request.maxTokens
      }),
      signal: request.signal
    });

    if (!response.ok) {
      throw new Error(`Model request failed with ${response.status}: ${await response.text()}`);
    }

    const raw = (await response.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            id?: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
    };

    const choice = raw.choices?.[0]?.message;
    if (!choice) {
      throw new Error("Model response did not include a message.");
    }

    const toolCalls = choice.tool_calls?.map((call, index) => ({
      id: call.id ?? `tool_call_${index}`,
      name: call.function?.name ?? "",
      input: parseToolArguments(call.function?.arguments ?? "{}")
    }));

    return {
      message: {
        role: "assistant",
        content: choice.content ?? "",
        toolCalls
      },
      toolCalls,
      usage: {
        inputTokens: raw.usage?.prompt_tokens,
        outputTokens: raw.usage?.completion_tokens,
        totalTokens: raw.usage?.total_tokens
      },
      raw
    };
  }

  async *stream(request: ModelRequest): AsyncIterable<ModelStreamEvent> {
    const response = await this.generate(request);
    if (response.message.content) {
      yield { type: "content_delta", delta: response.message.content };
    }
    for (const toolCall of response.toolCalls ?? []) {
      yield { type: "tool_call", toolCall };
    }
    yield { type: "done", response };
  }
}

function toOpenAIMessage(message: AgentMessage): OpenAIMessage {
  if (message.role === "assistant" && message.toolCalls?.length) {
    return {
      role: "assistant",
      content: message.content || null,
      tool_calls: message.toolCalls.map((toolCall) => ({
        id: toolCall.id,
        type: "function",
        function: {
          name: toolCall.name,
          arguments: JSON.stringify(toolCall.input)
        }
      }))
    };
  }
  if (message.role === "tool") {
    return {
      role: "tool",
      content: message.content,
      tool_call_id: message.toolCallId
    };
  }
  return {
    role: message.role,
    content: message.content,
    name: message.name
  };
}

function parseToolArguments(value: string): JsonObject {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as JsonObject;
    }
  } catch {
    // Keep the invalid payload visible to downstream error handling.
  }
  return { raw: value };
}
