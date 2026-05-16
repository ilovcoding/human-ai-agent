import { describe, expect, it } from "vitest";
import { Agent, EvalRunner, type ModelProvider } from "../src/index.js";

describe("EvalRunner", () => {
  it("runs fixture cases and returns pass/fail counts", async () => {
    const model: ModelProvider = {
      name: "echo",
      async generate(request) {
        return {
          message: {
            role: "assistant",
            content: `answer:${request.messages.at(-1)?.content ?? ""}`
          }
        };
      }
    };
    const agent = new Agent({ name: "eval-agent", systemPrompt: "Test.", model });
    const runner = new EvalRunner({ agent });

    const result = await runner.run([
      { id: "one", input: "alpha", expected: "alpha" },
      { id: "two", input: "beta", expected: "gamma" }
    ]);

    expect(result.total).toBe(2);
    expect(result.passed).toBe(1);
    expect(result.failed).toBe(1);
  });
});
