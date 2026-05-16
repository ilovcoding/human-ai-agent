import { afterEach, describe, expect, it, vi } from "vitest";
import { MCPClientToolProvider } from "../src/index.js";

describe("MCPClientToolProvider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("converts MCP tools into internal tool definitions", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          jsonrpc: "2.0",
          id: "1",
          result: {
            tools: [
              {
                name: "search",
                description: "Search documents",
                inputSchema: { type: "object", properties: { query: { type: "string" } } }
              }
            ]
          }
        })
      )
    );

    const provider = new MCPClientToolProvider({ endpoint: "http://localhost/mcp" });
    const tools = await provider.listTools();

    expect(tools[0]).toMatchObject({
      name: "search",
      description: "Search documents"
    });
  });

  it("calls MCP tools through JSON-RPC", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url, init) => {
        const body = JSON.parse(String(init?.body));
        if (body.method === "tools/list") {
          return Response.json({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              tools: [{ name: "echo", description: "Echo", inputSchema: { type: "object" } }]
            }
          });
        }
        return Response.json({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            content: [{ type: "text", text: "hello" }]
          }
        });
      })
    );

    const provider = new MCPClientToolProvider({ endpoint: "http://localhost/mcp" });
    const [tool] = await provider.getTools();
    const result = await tool.execute({ value: "hello" }, { runId: "r", sessionId: "s" });

    expect(result.content).toBe("hello");
  });
});
