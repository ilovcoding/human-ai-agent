import type { AgentRunRequest, AgentRunResponse } from "./types.js";

export class RemoteAgent {
  readonly endpoint: string;

  constructor(endpoint: string) {
    this.endpoint = endpoint.replace(/\/$/, "");
  }

  async run(input: AgentRunRequest["input"], options: Omit<AgentRunRequest, "input"> = {}): Promise<AgentRunResponse> {
    const response = await fetch(`${this.endpoint}/run`, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        input,
        ...options
      })
    });

    if (!response.ok) {
      throw new Error(`RemoteAgent.run failed with ${response.status}: ${await response.text()}`);
    }

    return (await response.json()) as AgentRunResponse;
  }

  async *stream(
    input: AgentRunRequest["input"],
    options: Omit<AgentRunRequest, "input"> = {}
  ): AsyncIterable<unknown> {
    const response = await fetch(`${this.endpoint}/stream`, {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        input,
        ...options
      })
    });

    if (!response.ok || !response.body) {
      throw new Error(`RemoteAgent.stream failed with ${response.status}: ${await response.text()}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.trim()) {
          yield JSON.parse(line) as unknown;
        }
      }
    }

    if (buffer.trim()) {
      yield JSON.parse(buffer) as unknown;
    }
  }
}
