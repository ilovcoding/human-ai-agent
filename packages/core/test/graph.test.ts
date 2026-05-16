import { describe, expect, it } from "vitest";
import { Graph, InMemoryTraceSink } from "../src/index.js";

describe("Graph", () => {
  it("runs sequential and conditional nodes", async () => {
    const graph = new Graph<{ value: number; route?: string }>()
      .addNode("one", (state) => ({ value: state.value + 1, route: "two" }))
      .addNode("two", (state) => ({ value: state.value * 3 }))
      .addConditionalEdge(Graph.START, () => "one")
      .addConditionalEdge("one", (state) => state.route)
      .addEdge("two", Graph.END);

    const result = await graph.run({ value: 1 });

    expect(result.state.value).toBe(6);
    expect(result.visited).toEqual(["one", "two"]);
  });

  it("emits trace events for node execution", async () => {
    const trace = new InMemoryTraceSink();
    const graph = new Graph<{ value: number }>({ trace })
      .addNode("one", (state) => ({ value: state.value + 1 }))
      .addEdge(Graph.START, "one");

    await graph.run({ value: 0 });

    expect(trace.events.map((event) => event.type)).toContain("graph:node:start");
    expect(trace.events.map((event) => event.type)).toContain("graph:node:end");
  });

  it("fails when maxSteps is exceeded", async () => {
    const graph = new Graph<{ value: number }>()
      .addNode("loop", (state) => ({ value: state.value + 1 }))
      .addEdge(Graph.START, "loop")
      .addEdge("loop", "loop");

    await expect(graph.run({ value: 0 }, { maxSteps: 2 })).rejects.toThrow("maxSteps=2");
  });
});
