import {
  Agent,
  EvalRunner,
  FunctionTool,
  Graph,
  InMemoryTraceSink,
  type ModelProvider
} from "@human-ai-agent/core";
import { AgentService, InMemoryRegistry, RemoteAgent } from "@human-ai-agent/protocol";

const trace = new InMemoryTraceSink();

const calculator = new FunctionTool(
  {
    name: "calculator.add",
    description: "Add two numbers.",
    inputSchema: {
      type: "object",
      properties: {
        a: { type: "number", description: "First number" },
        b: { type: "number", description: "Second number" }
      },
      required: ["a", "b"]
    }
  },
  (input) => {
    const a = Number(input.a);
    const b = Number(input.b);
    return {
      content: `${a + b}`,
      data: { result: a + b }
    };
  }
);

const model: ModelProvider = {
  name: "scripted-openai-compatible",
  async generate(request) {
    const last = request.messages.at(-1);
    const hasToolResult = request.messages.some((message) => message.role === "tool");

    if (!hasToolResult && last?.content.includes("2 + 3")) {
      return {
        message: {
          role: "assistant",
          content: "",
          toolCalls: [
            {
              id: "call_add",
              name: "calculator.add",
              input: { a: 2, b: 3 }
            }
          ]
        },
        toolCalls: [
          {
            id: "call_add",
            name: "calculator.add",
            input: { a: 2, b: 3 }
          }
        ]
      };
    }

    const toolResult = [...request.messages].reverse().find((message) => message.role === "tool")?.content;
    return {
      message: {
        role: "assistant",
        content: toolResult ? `The answer is ${toolResult}.` : "I can answer directly."
      }
    };
  }
};

const agent = new Agent({
  name: "basic-agent",
  systemPrompt: "You are a concise enterprise assistant.",
  model,
  tools: [calculator],
  trace
});

const graph = new Graph<{ input: string; output?: string }>({ trace })
  .addNode("run-agent", async (state) => {
    const result = await agent.run(state.input, { sessionId: "example" });
    return { output: result.output };
  })
  .addEdge(Graph.START, "run-agent")
  .addEdge("run-agent", Graph.END);

const graphResult = await graph.run({ input: "What is 2 + 3?" });
console.log("Graph output:", graphResult.state.output);

const evalRunner = new EvalRunner({ agent, trace });
const evalResult = await evalRunner.run([
  {
    id: "adds-numbers",
    input: "What is 2 + 3?",
    expected: "5"
  }
]);
console.log("Eval:", evalResult);

const registry = new InMemoryRegistry();
const service = await AgentService.start(agent, {
  registry,
  card: {
    name: "basic-agent",
    version: "0.1.0",
    description: "Example enterprise assistant.",
    capabilities: ["calculator"],
    inputModes: ["text"],
    outputModes: ["text"]
  }
});

const discovered = await registry.discover({ capability: "calculator" });
console.log("Registry:", discovered.map((card) => card.name));

const remote = new RemoteAgent(service.url);
const remoteResult = await remote.run("What is 2 + 3?", { sessionId: "remote-example" });
console.log("Remote output:", remoteResult.output);

await service.close();
console.log("Trace events:", trace.events.length);
