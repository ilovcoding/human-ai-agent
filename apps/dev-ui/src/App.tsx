import {
  Activity,
  Boxes,
  Braces,
  CheckCircle2,
  Circle,
  Clock3,
  Database,
  GitBranch,
  Play,
  Radio,
  Search,
  ShieldCheck,
  TerminalSquare,
  Wrench
} from "lucide-react";

const messages = [
  {
    role: "user",
    content: "Summarize Q2 revenue anomalies and check whether any CRM accounts need follow-up."
  },
  {
    role: "assistant",
    content: "I will inspect the warehouse summary, then check CRM follow-up status for affected accounts."
  },
  {
    role: "tool",
    name: "warehouse.query",
    content: "3 regions exceeded anomaly threshold; East Enterprise is the largest outlier."
  },
  {
    role: "assistant",
    content: "East Enterprise needs an account owner follow-up. I drafted a concise handoff note."
  }
];

const traces = [
  { type: "agent:start", name: "enterprise-assistant", duration: "0ms", status: "ok" },
  { type: "model:end", name: "openai-compatible", duration: "842ms", status: "ok" },
  { type: "tool:end", name: "warehouse.query", duration: "118ms", status: "ok" },
  { type: "tool:end", name: "crm.lookup", duration: "94ms", status: "ok" },
  { type: "agent:end", name: "enterprise-assistant", duration: "1.4s", status: "ok" }
];

const graphNodes = [
  { name: "understand", state: "done" },
  { name: "retrieve", state: "done" },
  { name: "act", state: "active" },
  { name: "review", state: "idle" }
];

const evalCases = [
  { id: "tool-routing", passed: true, output: "selected warehouse.query" },
  { id: "crm-follow-up", passed: true, output: "found owner and next action" },
  { id: "no-tool-needed", passed: true, output: "answered directly" }
];

export function App() {
  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Workspace navigation">
        <div className="brand-row">
          <div className="brand-mark" aria-hidden="true">
            <Boxes size={20} />
          </div>
          <div>
            <p className="eyebrow">Human AI Agent</p>
            <h1>Dev Console</h1>
          </div>
        </div>

        <nav className="nav-list" aria-label="Primary">
          <a className="nav-item active" href="#run">
            <Play size={18} />
            Runs
          </a>
          <a className="nav-item" href="#agents">
            <Braces size={18} />
            Agents
          </a>
          <a className="nav-item" href="#tools">
            <Wrench size={18} />
            Tools
          </a>
          <a className="nav-item" href="#registry">
            <Radio size={18} />
            Registry
          </a>
        </nav>

        <section className="agent-summary" aria-labelledby="agent-summary-title">
          <h2 id="agent-summary-title">Active Agent</h2>
          <p className="agent-name">enterprise-assistant</p>
          <div className="status-row">
            <span className="status-dot" />
            Ready for local runs
          </div>
        </section>
      </aside>

      <section className="workspace" aria-label="Agent run workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Run session</p>
            <h2>Q2 anomaly workflow</h2>
          </div>
          <div className="toolbar" aria-label="Run actions">
            <button type="button" className="icon-button" aria-label="Search runs">
              <Search size={18} />
            </button>
            <button type="button" className="primary-button">
              <Play size={16} />
              Run sample
            </button>
          </div>
        </header>

        <div className="content-grid">
          <section className="panel transcript-panel" id="run" aria-labelledby="transcript-title">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Messages</p>
                <h3 id="transcript-title">Transcript</h3>
              </div>
              <span className="metric-pill">
                <Clock3 size={14} />
                1.4s
              </span>
            </div>

            <div className="message-list">
              {messages.map((message, index) => (
                <article className={`message ${message.role}`} key={`${message.role}-${index}`}>
                  <div className="message-meta">
                    <span>{message.name ?? message.role}</span>
                    {message.role === "tool" ? <Wrench size={14} /> : <Circle size={10} />}
                  </div>
                  <p>{message.content}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="panel graph-panel" aria-labelledby="graph-title">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Graph</p>
                <h3 id="graph-title">State Path</h3>
              </div>
              <GitBranch size={18} />
            </div>
            <div className="graph-list">
              {graphNodes.map((node) => (
                <div className={`graph-node ${node.state}`} key={node.name}>
                  <span className="node-indicator" />
                  <span>{node.name}</span>
                  <small>{node.state}</small>
                </div>
              ))}
            </div>
          </section>

          <section className="panel trace-panel" aria-labelledby="trace-title">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Trace</p>
                <h3 id="trace-title">Timeline</h3>
              </div>
              <Activity size={18} />
            </div>
            <div className="trace-list">
              {traces.map((trace) => (
                <div className="trace-row" key={`${trace.type}-${trace.name}`}>
                  <div>
                    <strong>{trace.type}</strong>
                    <span>{trace.name}</span>
                  </div>
                  <time>{trace.duration}</time>
                </div>
              ))}
            </div>
          </section>

          <section className="panel tools-panel" id="tools" aria-labelledby="tools-title">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Tools</p>
                <h3 id="tools-title">Connected Capabilities</h3>
              </div>
              <ShieldCheck size={18} />
            </div>
            <div className="tool-grid">
              <Capability icon={<Database size={18} />} name="warehouse.query" detail="Internal analytics API" />
              <Capability icon={<Wrench size={18} />} name="crm.lookup" detail="Account ownership lookup" />
              <Capability icon={<TerminalSquare size={18} />} name="mcp.filesystem" detail="MCP tool provider" />
            </div>
          </section>

          <section className="panel eval-panel" aria-labelledby="eval-title">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Evaluation</p>
                <h3 id="eval-title">Regression Set</h3>
              </div>
              <span className="metric-pill success">3/3 pass</span>
            </div>
            <div className="eval-list">
              {evalCases.map((testCase) => (
                <div className="eval-row" key={testCase.id}>
                  <CheckCircle2 size={17} />
                  <div>
                    <strong>{testCase.id}</strong>
                    <span>{testCase.output}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}

function Capability({ icon, name, detail }: { icon: React.ReactNode; name: string; detail: string }) {
  return (
    <article className="capability">
      <div className="capability-icon" aria-hidden="true">
        {icon}
      </div>
      <div>
        <strong>{name}</strong>
        <span>{detail}</span>
      </div>
    </article>
  );
}
