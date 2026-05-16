import type { AgentCard, RegistryQuery } from "./types.js";

export interface Registry {
  register(card: AgentCard): Promise<void>;
  discover(query?: RegistryQuery): Promise<AgentCard[]>;
}

export class InMemoryRegistry implements Registry {
  readonly #cards = new Map<string, AgentCard>();

  async register(card: AgentCard): Promise<void> {
    this.#cards.set(`${card.name}@${card.version}`, structuredClone(card));
  }

  async discover(query: RegistryQuery = {}): Promise<AgentCard[]> {
    return [...this.#cards.values()]
      .filter((card) => (query.name ? card.name === query.name : true))
      .filter((card) => (query.capability ? card.capabilities.includes(query.capability) : true))
      .map((card) => structuredClone(card));
  }
}
