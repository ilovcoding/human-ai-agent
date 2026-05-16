import type { JsonObject, JsonValue, RunContext } from "./types.js";

export type JsonSchema = {
  type?: string;
  description?: string;
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  required?: string[];
  enum?: JsonValue[];
  additionalProperties?: boolean | JsonSchema;
};

export interface ToolResult {
  content: string;
  data?: JsonValue;
  metadata?: Record<string, unknown>;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: JsonSchema;
}

export interface Tool extends ToolDefinition {
  execute(input: JsonObject, context: RunContext): Promise<ToolResult>;
}

export type ToolHandler = (input: JsonObject, context: RunContext) => Promise<ToolResult> | ToolResult;

export class FunctionTool implements Tool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly #handler: ToolHandler;

  constructor(definition: ToolDefinition, handler: ToolHandler) {
    this.name = definition.name;
    this.description = definition.description;
    this.inputSchema = definition.inputSchema;
    this.#handler = handler;
  }

  async execute(input: JsonObject, context: RunContext): Promise<ToolResult> {
    return this.#handler(input, context);
  }
}

export class ToolRegistry {
  readonly #tools = new Map<string, Tool>();

  constructor(tools: Tool[] = []) {
    for (const tool of tools) {
      this.register(tool);
    }
  }

  register(tool: Tool): void {
    if (this.#tools.has(tool.name)) {
      throw new Error(`Tool '${tool.name}' is already registered.`);
    }
    this.#tools.set(tool.name, tool);
  }

  get(name: string): Tool | undefined {
    return this.#tools.get(name);
  }

  list(): Tool[] {
    return [...this.#tools.values()];
  }

  definitions(): ToolDefinition[] {
    return this.list().map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema
    }));
  }
}
