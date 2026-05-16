import type { TraceSink } from "./trace.js";
import { NoopTraceSink } from "./trace.js";
import { asErrorMessage, createId } from "./types.js";

export type GraphState = Record<string, unknown>;

export interface GraphContext<S extends GraphState = GraphState> {
  runId: string;
  trace: TraceSink;
  signal?: AbortSignal;
  metadata?: Record<string, unknown>;
  state: S;
}

export type GraphNode<S extends GraphState = GraphState> = (
  state: S,
  context: GraphContext<S>
) => Promise<Partial<S> | S | void> | Partial<S> | S | void;

export type GraphCondition<S extends GraphState = GraphState> = (state: S) => string | undefined;

export interface GraphRunOptions {
  runId?: string;
  signal?: AbortSignal;
  metadata?: Record<string, unknown>;
  maxSteps?: number;
}

export interface GraphRunResult<S extends GraphState = GraphState> {
  runId: string;
  state: S;
  visited: string[];
}

type Edge<S extends GraphState> =
  | { type: "static"; to: string }
  | { type: "conditional"; route: GraphCondition<S> };

export class Graph<S extends GraphState = GraphState> {
  static readonly START = "__start__";
  static readonly END = "__end__";

  readonly #nodes = new Map<string, GraphNode<S>>();
  readonly #edges = new Map<string, Edge<S>[]>();
  readonly #trace: TraceSink;

  constructor(options: { trace?: TraceSink } = {}) {
    this.#trace = options.trace ?? new NoopTraceSink();
  }

  addNode(name: string, node: GraphNode<S>): this {
    if (name === Graph.START || name === Graph.END) {
      throw new Error(`'${name}' is a reserved graph node name.`);
    }
    if (this.#nodes.has(name)) {
      throw new Error(`Graph node '${name}' already exists.`);
    }
    this.#nodes.set(name, node);
    return this;
  }

  addEdge(from: string, to: string): this {
    const edges = this.#edges.get(from) ?? [];
    edges.push({ type: "static", to });
    this.#edges.set(from, edges);
    return this;
  }

  addConditionalEdge(from: string, route: GraphCondition<S>): this {
    const edges = this.#edges.get(from) ?? [];
    edges.push({ type: "conditional", route });
    this.#edges.set(from, edges);
    return this;
  }

  async run(initialState: S, options: GraphRunOptions = {}): Promise<GraphRunResult<S>> {
    const runId = options.runId ?? createId("graph_run");
    const maxSteps = options.maxSteps ?? 50;
    const visited: string[] = [];
    let state = { ...initialState } as S;
    let current = this.#resolveNext(Graph.START, state);

    for (let step = 0; current && current !== Graph.END; step += 1) {
      if (step >= maxSteps) {
        throw new Error(`Graph exceeded maxSteps=${maxSteps}.`);
      }
      const node = this.#nodes.get(current);
      if (!node) {
        throw new Error(`Graph node '${current}' is not registered.`);
      }

      const started = performance.now();
      await this.#trace.emit({
        runId,
        type: "graph:node:start",
        name: current,
        metadata: { step, state }
      });

      try {
        const update = await node(state, {
          runId,
          trace: this.#trace,
          signal: options.signal,
          metadata: options.metadata,
          state
        });
        if (update && typeof update === "object") {
          state = { ...state, ...update } as S;
        }
        visited.push(current);
        await this.#trace.emit({
          runId,
          type: "graph:node:end",
          name: current,
          durationMs: performance.now() - started,
          metadata: { step, state }
        });
        current = this.#resolveNext(current, state);
      } catch (error) {
        await this.#trace.emit({
          runId,
          type: "error",
          name: current,
          durationMs: performance.now() - started,
          error: asErrorMessage(error)
        });
        throw error;
      }
    }

    return { runId, state, visited };
  }

  #resolveNext(from: string, state: S): string | undefined {
    const edges = this.#edges.get(from) ?? [];
    if (edges.length === 0) {
      return Graph.END;
    }

    for (const edge of edges) {
      if (edge.type === "conditional") {
        const destination = edge.route(state);
        if (destination) {
          return destination;
        }
      } else {
        return edge.to;
      }
    }

    return Graph.END;
  }
}
