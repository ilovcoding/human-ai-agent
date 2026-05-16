import type { Agent, AgentRunResult } from "./agent.js";
import type { TraceSink } from "./trace.js";
import { createId } from "./types.js";

export interface EvalCase {
  id: string;
  input: string;
  expected?: string;
  assert?: (result: AgentRunResult) => boolean | Promise<boolean>;
}

export interface EvalCaseResult {
  id: string;
  passed: boolean;
  output: string;
  error?: string;
}

export interface EvalRunResult {
  runId: string;
  total: number;
  passed: number;
  failed: number;
  cases: EvalCaseResult[];
}

export class EvalRunner {
  readonly #agent: Agent;
  readonly #trace?: TraceSink;

  constructor(options: { agent: Agent; trace?: TraceSink }) {
    this.#agent = options.agent;
    this.#trace = options.trace;
  }

  async run(cases: EvalCase[]): Promise<EvalRunResult> {
    const runId = createId("eval");
    const results: EvalCaseResult[] = [];

    for (const testCase of cases) {
      try {
        const result = await this.#agent.run(testCase.input, {
          sessionId: `${runId}:${testCase.id}`,
          metadata: { evalCaseId: testCase.id }
        });
        const passed = testCase.assert
          ? await testCase.assert(result)
          : testCase.expected
            ? result.output.includes(testCase.expected)
            : Boolean(result.output);

        results.push({
          id: testCase.id,
          passed,
          output: result.output
        });

        await this.#trace?.emit({
          runId,
          type: "eval:case:end",
          name: testCase.id,
          metadata: { passed, output: result.output }
        });
      } catch (error) {
        results.push({
          id: testCase.id,
          passed: false,
          output: "",
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    const passed = results.filter((result) => result.passed).length;
    return {
      runId,
      total: results.length,
      passed,
      failed: results.length - passed,
      cases: results
    };
  }
}
