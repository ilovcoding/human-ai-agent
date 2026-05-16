import { describe, expect, it } from "vitest";
import {
  Agent,
  FunctionTool,
  InMemoryMemoryStore,
  InMemoryTraceSink,
  type ModelProvider
} from "../src/index.js";

describe("Agent", () => {
  it("returns a direct model answer", async () => {
    const agent = new Agent({
      name: "direct",
      systemPrompt: "Be concise.",
      model: directModel("hello back")
    });

    const result = await agent.run("hello", { sessionId: "s1" });

    expect(result.output).toBe("hello back");
    expect(result.steps).toBe(1);
  });

  it("executes a tool call and continues the loop", async () => {
    const trace = new InMemoryTraceSink();
    const agent = new Agent({
      name: "tool-user",
      systemPrompt: "Use tools.",
      trace,
      model: {
        name: "scripted",
        async generate(request) {
          const toolResult = request.messages.find((message) => message.role === "tool");
          if (toolResult) {
            return { message: { role: "assistant", content: `sum=${toolResult.content}` } };
          }
          return {
            message: {
              role: "assistant",
              content: "",
              toolCalls: [{ id: "add-1", name: "add", input: { a: 2, b: 3 } }]
            },
            toolCalls: [{ id: "add-1", name: "add", input: { a: 2, b: 3 } }]
          };
        }
      },
      tools: [
        new FunctionTool(
          {
            name: "add",
            description: "Add two numbers.",
            inputSchema: { type: "object" }
          },
          (input) => ({ content: String(Number(input.a) + Number(input.b)) })
        )
      ]
    });

    const result = await agent.run("add numbers", { sessionId: "s2" });

    expect(result.output).toBe("sum=5");
    expect(trace.events.some((event) => event.type === "tool:end" && event.name === "add")).toBe(true);
  });

  it("records tool errors and lets the model recover", async () => {
    const trace = new InMemoryTraceSink();
    const agent = new Agent({
      name: "recover",
      systemPrompt: "Recover.",
      trace,
      model: {
        name: "scripted",
        async generate(request) {
          const toolResult = request.messages.find((message) => message.role === "tool");
          if (toolResult) {
            return { message: { role: "assistant", content: "recovered" } };
          }
          return {
            message: {
              role: "assistant",
              content: "",
              toolCalls: [{ id: "missing-1", name: "missing", input: {} }]
            },
            toolCalls: [{ id: "missing-1", name: "missing", input: {} }]
          };
        }
      }
    });

    const result = await agent.run("call missing", { sessionId: "s3" });

    expect(result.output).toBe("recovered");
    expect(trace.events.some((event) => event.type === "error" && event.name === "missing")).toBe(true);
  });

  it("keeps messages isolated by session", async () => {
    const memory = new InMemoryMemoryStore();
    const agent = new Agent({
      name: "memory",
      systemPrompt: "Remember.",
      memory,
      model: directModel("ok")
    });

    await agent.run("first", { sessionId: "a" });
    await agent.run("second", { sessionId: "b" });

    expect((await memory.getMessages("a")).some((message) => message.content === "first")).toBe(true);
    expect((await memory.getMessages("a")).some((message) => message.content === "second")).toBe(false);
  });
});

function directModel(output: string): ModelProvider {
  return {
    name: "direct",
    async generate() {
      return { message: { role: "assistant", content: output } };
    }
  };
}
