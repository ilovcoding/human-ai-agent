import { FunctionTool, type JsonSchema, type Tool, type ToolDefinition } from "./tool.js";
import type { JsonObject, JsonValue } from "./types.js";

export interface MCPClientToolProviderOptions {
  endpoint: string;
  headers?: Record<string, string>;
}

type JsonRpcResponse<T> = {
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
};

type MCPToolDescription = {
  name: string;
  description?: string;
  inputSchema?: JsonSchema;
};

type MCPToolsListResult = {
  tools?: MCPToolDescription[];
};

type MCPToolsCallResult = {
  content?: Array<{ type?: string; text?: string; [key: string]: unknown }>;
  structuredContent?: JsonValue;
  isError?: boolean;
};

export class MCPClientToolProvider {
  readonly #endpoint: string;
  readonly #headers: Record<string, string>;

  constructor(options: MCPClientToolProviderOptions) {
    this.#endpoint = options.endpoint;
    this.#headers = options.headers ?? {};
  }

  async listTools(): Promise<ToolDefinition[]> {
    const result = await this.#request<MCPToolsListResult>("tools/list", {});
    return (result.tools ?? []).map((tool) => ({
      name: tool.name,
      description: tool.description ?? `MCP tool ${tool.name}`,
      inputSchema: tool.inputSchema ?? { type: "object", properties: {} }
    }));
  }

  async getTools(): Promise<Tool[]> {
    const definitions = await this.listTools();
    return definitions.map(
      (definition) =>
        new FunctionTool(definition, async (input) => {
          const result = await this.callTool(definition.name, input);
          const text = result.content
            ?.map((item) => (typeof item.text === "string" ? item.text : JSON.stringify(item)))
            .join("\n");

          return {
            content: text || JSON.stringify(result.structuredContent ?? {}),
            data: result.structuredContent,
            metadata: { isError: result.isError }
          };
        })
    );
  }

  async callTool(name: string, arguments_: JsonObject): Promise<MCPToolsCallResult> {
    return this.#request<MCPToolsCallResult>("tools/call", {
      name,
      arguments: arguments_
    });
  }

  async #request<T>(method: string, params: JsonObject): Promise<T> {
    const response = await fetch(this.#endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...this.#headers
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        method,
        params
      })
    });

    if (!response.ok) {
      throw new Error(`MCP request failed with ${response.status}: ${await response.text()}`);
    }

    const payload = (await response.json()) as JsonRpcResponse<T>;
    if (payload.error) {
      throw new Error(`MCP ${method} failed: ${payload.error.message}`);
    }
    if (payload.result === undefined) {
      throw new Error(`MCP ${method} did not return a result.`);
    }
    return payload.result;
  }
}
