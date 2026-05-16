import type { MemoryStore } from "./memory.js";
import { InMemoryMemoryStore } from "./memory.js";
import type { ModelProvider } from "./model.js";
import type { Tool } from "./tool.js";
import { ToolRegistry } from "./tool.js";
import type { TraceSink } from "./trace.js";
import { NoopTraceSink } from "./trace.js";
import { asErrorMessage, createId, type AgentMessage, type RunContext } from "./types.js";

export interface AgentOptions {
  name: string;
  systemPrompt: string;
  model: ModelProvider;
  tools?: Tool[];
  memory?: MemoryStore;
  trace?: TraceSink;
  maxSteps?: number;
}

export interface AgentRunOptions {
  sessionId?: string;
  signal?: AbortSignal;
  metadata?: Record<string, unknown>;
}

export interface AgentRunResult {
  runId: string;
  sessionId: string;
  output: string;
  messages: AgentMessage[];
  steps: number;
}

export type AgentStreamEvent =
  | { type: "message"; message: AgentMessage }
  | { type: "done"; result: AgentRunResult };

export class Agent {
  readonly name: string;
  readonly systemPrompt: string;
  readonly model: ModelProvider;
  readonly memory: MemoryStore;
  readonly trace: TraceSink;
  readonly tools: ToolRegistry;
  readonly maxSteps: number;

  constructor(options: AgentOptions) {
    this.name = options.name;
    this.systemPrompt = options.systemPrompt;
    this.model = options.model;
    this.memory = options.memory ?? new InMemoryMemoryStore();
    this.trace = options.trace ?? new NoopTraceSink();
    this.tools = new ToolRegistry(options.tools ?? []);
    this.maxSteps = options.maxSteps ?? 8;
  }

  async run(input: string | AgentMessage[], options: AgentRunOptions = {}): Promise<AgentRunResult> {
    const runId = createId("run");
    const sessionId = options.sessionId ?? createId("session");
    const context: RunContext = {
      runId,
      sessionId,
      signal: options.signal,
      metadata: options.metadata
    };

    await this.trace.emit({
      runId,
      sessionId,
      type: "agent:start",
      name: this.name,
      metadata: options.metadata
    });

    const previousMessages = await this.memory.getMessages(sessionId);
    const newMessages = normalizeInput(input);
    const workingMessages: AgentMessage[] = [
      { role: "system", content: this.systemPrompt },
      ...previousMessages,
      ...newMessages
    ];

    for (const message of newMessages) {
      await this.memory.appendMessage(sessionId, message);
    }

    let output = "";
    let steps = 0;

    try {
      for (steps = 1; steps <= this.maxSteps; steps += 1) {
        const modelStart = performance.now();
        await this.trace.emit({
          runId,
          sessionId,
          type: "model:start",
          name: this.model.name,
          metadata: { step: steps }
        });

        const response = await this.model.generate({
          messages: workingMessages,
          tools: this.tools.definitions(),
          signal: options.signal,
          metadata: options.metadata
        });

        await this.trace.emit({
          runId,
          sessionId,
          type: "model:end",
          name: this.model.name,
          durationMs: performance.now() - modelStart,
          usage: response.usage,
          metadata: { step: steps }
        });

        const assistantMessage = response.message;
        workingMessages.push(assistantMessage);
        await this.memory.appendMessage(sessionId, assistantMessage);

        const toolCalls = response.toolCalls ?? assistantMessage.toolCalls ?? [];
        if (toolCalls.length === 0) {
          output = assistantMessage.content;
          break;
        }

        for (const toolCall of toolCalls) {
          const tool = this.tools.get(toolCall.name);
          const toolStart = performance.now();
          await this.trace.emit({
            runId,
            sessionId,
            type: "tool:start",
            name: toolCall.name,
            toolCall,
            metadata: { step: steps }
          });

          const toolMessage: AgentMessage = {
            role: "tool",
            toolCallId: toolCall.id,
            name: toolCall.name,
            content: ""
          };

          try {
            if (!tool) {
              throw new Error(`Tool '${toolCall.name}' is not registered.`);
            }
            const result = await tool.execute(toolCall.input, context);
            toolMessage.content = result.content;
            toolMessage.metadata = result.metadata;
            await this.trace.emit({
              runId,
              sessionId,
              type: "tool:end",
              name: toolCall.name,
              toolCall,
              durationMs: performance.now() - toolStart,
              metadata: { data: result.data, step: steps }
            });
          } catch (error) {
            const message = asErrorMessage(error);
            toolMessage.content = JSON.stringify({ error: message });
            await this.trace.emit({
              runId,
              sessionId,
              type: "error",
              name: toolCall.name,
              toolCall,
              durationMs: performance.now() - toolStart,
              error: message,
              metadata: { step: steps }
            });
          }

          workingMessages.push(toolMessage);
          await this.memory.appendMessage(sessionId, toolMessage);
        }
      }

      if (!output) {
        output = `Agent stopped after reaching maxSteps=${this.maxSteps}.`;
      }

      const result: AgentRunResult = {
        runId,
        sessionId,
        output,
        messages: workingMessages.filter((message) => message.role !== "system"),
        steps: Math.min(steps, this.maxSteps)
      };

      await this.trace.emit({
        runId,
        sessionId,
        type: "agent:end",
        name: this.name,
        metadata: { steps: result.steps }
      });

      return result;
    } catch (error) {
      await this.trace.emit({
        runId,
        sessionId,
        type: "error",
        name: this.name,
        error: asErrorMessage(error)
      });
      throw error;
    }
  }

  async *stream(input: string | AgentMessage[], options: AgentRunOptions = {}): AsyncIterable<AgentStreamEvent> {
    const result = await this.run(input, options);
    for (const message of result.messages) {
      yield { type: "message", message };
    }
    yield { type: "done", result };
  }
}

function normalizeInput(input: string | AgentMessage[]): AgentMessage[] {
  if (typeof input === "string") {
    return [{ role: "user", content: input }];
  }
  return input;
}
