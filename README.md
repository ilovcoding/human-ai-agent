# 智能体开发框架

TypeScript enterprise agent framework V1.

## Packages

- `packages/core`: Agent loop, graph runtime, tools, MCP adapter, memory, trace, eval.
- `packages/protocol`: Agent card, in-memory registry, HTTP agent service, remote agent client.
- `apps/dev-ui`: Vite React development console for runs, tools, graph state, traces, and evals.
- `examples/basic-agent`: End-to-end local example.

## Commands

```bash
pnpm install
pnpm test
pnpm build
pnpm example:basic
pnpm dev:ui
```

## V1 Scope

- OpenAI-compatible model provider first.
- Single-process runtime with distributed-ready interfaces.
- MCP client adapter through JSON-RPC HTTP transport.
- In-memory memory, registry, and trace sinks with adapter interfaces for future Redis/Postgres/Nacos/etcd implementations.
- Dev UI is a debugging console, not a low-code builder.
