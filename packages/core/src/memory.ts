import type { AgentMessage, JsonValue } from "./types.js";

export interface MemoryStore {
  get(key: string): Promise<JsonValue | undefined>;
  set(key: string, value: JsonValue): Promise<void>;
  appendMessage(sessionId: string, message: AgentMessage): Promise<void>;
  getMessages(sessionId: string): Promise<AgentMessage[]>;
  search(query: string, options?: { sessionId?: string; limit?: number }): Promise<AgentMessage[]>;
}

export class InMemoryMemoryStore implements MemoryStore {
  readonly #values = new Map<string, JsonValue>();
  readonly #messages = new Map<string, AgentMessage[]>();

  async get(key: string): Promise<JsonValue | undefined> {
    return this.#values.get(key);
  }

  async set(key: string, value: JsonValue): Promise<void> {
    this.#values.set(key, value);
  }

  async appendMessage(sessionId: string, message: AgentMessage): Promise<void> {
    const messages = this.#messages.get(sessionId) ?? [];
    messages.push(structuredClone(message));
    this.#messages.set(sessionId, messages);
  }

  async getMessages(sessionId: string): Promise<AgentMessage[]> {
    return structuredClone(this.#messages.get(sessionId) ?? []);
  }

  async search(query: string, options: { sessionId?: string; limit?: number } = {}): Promise<AgentMessage[]> {
    const normalized = query.toLowerCase();
    const pools = options.sessionId
      ? [this.#messages.get(options.sessionId) ?? []]
      : [...this.#messages.values()];

    return pools
      .flat()
      .filter((message) => message.content.toLowerCase().includes(normalized))
      .slice(0, options.limit ?? 10)
      .map((message) => structuredClone(message));
  }
}
