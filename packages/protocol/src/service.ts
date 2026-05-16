import type { Agent } from "@human-ai-agent/core";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Registry } from "./registry.js";
import type { AgentCard, AgentRunRequest } from "./types.js";

export interface AgentServiceConfig {
  card: Omit<AgentCard, "endpoint"> & { endpoint?: AgentCard["endpoint"] };
  host?: string;
  port?: number;
  registry?: Registry;
}

export interface AgentServiceHandle {
  card: AgentCard;
  url: string;
  close(): Promise<void>;
}

export class AgentService {
  static async start(agent: Agent, config: AgentServiceConfig): Promise<AgentServiceHandle> {
    const host = config.host ?? "127.0.0.1";
    const server = createServer(async (request, response) => {
      try {
        await route(agent, currentCard(), request, response);
      } catch (error) {
        writeJson(response, 500, {
          error: error instanceof Error ? error.message : String(error)
        });
      }
    });

    await listen(server, config.port ?? 0, host);
    const address = server.address() as AddressInfo;
    const url = `http://${host}:${address.port}`;
    const card: AgentCard = {
      ...config.card,
      endpoint: config.card.endpoint ?? {
        url,
        transport: "http",
        supportsStreaming: true
      }
    };

    await config.registry?.register(card);

    function currentCard(): AgentCard {
      return card;
    }

    return {
      card,
      url,
      close: () =>
        new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        })
    };
  }
}

async function route(agent: Agent, card: AgentCard, request: IncomingMessage, response: ServerResponse): Promise<void> {
  const method = request.method ?? "GET";
  const url = new URL(request.url ?? "/", "http://localhost");

  if (method === "GET" && (url.pathname === "/agent-card" || url.pathname === "/.well-known/agent-card")) {
    writeJson(response, 200, card);
    return;
  }

  if (method === "POST" && url.pathname === "/run") {
    const body = await readJson<AgentRunRequest>(request);
    const result = await agent.run(body.input, {
      sessionId: body.sessionId,
      metadata: body.metadata
    });
    writeJson(response, 200, result);
    return;
  }

  if (method === "POST" && url.pathname === "/stream") {
    const body = await readJson<AgentRunRequest>(request);
    response.writeHead(200, {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-cache"
    });
    for await (const event of agent.stream(body.input, {
      sessionId: body.sessionId,
      metadata: body.metadata
    })) {
      response.write(`${JSON.stringify(event)}\n`);
    }
    response.end();
    return;
  }

  writeJson(response, 404, { error: "Not found" });
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
}

async function readJson<T>(request: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) {
    return {} as T;
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
}

function writeJson(response: ServerResponse, statusCode: number, payload: unknown): void {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload));
}
