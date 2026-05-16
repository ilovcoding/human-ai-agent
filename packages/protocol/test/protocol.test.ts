import { describe, expect, it } from "vitest";
import { Agent, type ModelProvider } from "@human-ai-agent/core";
import { AgentService, InMemoryRegistry, RemoteAgent } from "../src/index.js";

describe("protocol", () => {
  it("registers and discovers agent cards", async () => {
    const registry = new InMemoryRegistry();
    await registry.register({
      name: "finance-agent",
      version: "0.1.0",
      description: "Finance helper",
      capabilities: ["finance"],
      inputModes: ["text"],
      outputModes: ["text"],
      endpoint: { url: "http://localhost:3000", transport: "http" }
    });

    expect(await registry.discover({ capability: "finance" })).toHaveLength(1);
    expect(await registry.discover({ capability: "crm" })).toHaveLength(0);
  });

  it("exposes an AgentService and calls it through RemoteAgent", async () => {
    const model: ModelProvider = {
      name: "direct",
      async generate() {
        return { message: { role: "assistant", content: "remote-ok" } };
      }
    };
    const agent = new Agent({ name: "remote", systemPrompt: "Remote.", model });
    const registry = new InMemoryRegistry();
    const service = await AgentService.start(agent, {
      registry,
      card: {
        name: "remote",
        version: "0.1.0",
        description: "Remote test",
        capabilities: ["test"],
        inputModes: ["text"],
        outputModes: ["text"]
      }
    });

    try {
      const remote = new RemoteAgent(service.url);
      const result = await remote.run("hello", { sessionId: "remote-test" });

      expect(result.output).toBe("remote-ok");
      expect(await registry.discover({ name: "remote" })).toHaveLength(1);
    } finally {
      await service.close();
    }
  });
});
