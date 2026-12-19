"use client";

import Link from "next/link";
import Image from "next/image";
import React, { FormEvent, useCallback, useEffect, useState, useSyncExternalStore } from "react";

type WorkspaceView =
  | "overview"
  | "assistant"
  | "generator"
  | "repositories"
  | "files"
  | "runs"
  | "activity"
  | "settings"
  | "admin";

type Repository = {
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  description: string | null;
};

type GitHubConnection = {
  github_username: string;
  avatar_url: string | null;
  connected_at: string;
} | null;

type CreditAccount = {
  credits_remaining: number;
  monthly_limit: number;
  updated_at: string;
} | null;

type ActivityItem = {
  id: string;
  event: string;
  created_at: string;
};

type Conversation = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

type WorkflowRun = {
  id: number;
  name: string | null;
  run_number: number;
  status: string;
  conclusion: string | null;
  branch: string | null;
  html_url: string;
  created_at: string;
  updated_at: string;
  head_sha: string;
};

type WorkflowJob = {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  started_at: string | null;
  completed_at: string | null;
};

type AdminUser = {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  suspended_at: string | null;
};

type AdminUserDetail = {
  user: AdminUser;
  credits: { credits_remaining: number; monthly_limit: number } | null;
  aiUsage: { id: string; provider: string; model: string; request_type: string; credits_used: number; created_at: string }[];
  workflowActivity: { id: string; repository_full_name: string; workflow_path: string; action: string; created_at: string }[];
  auditLogs: { id: string; event: string; metadata: Record<string, unknown>; created_at: string }[];
};

type AdminStats = {
  users: number;
  workflows: number;
  aiRequests: number;
  recentCreditsUsed: number;
  recentUsageSampled: boolean;
};

type Props = {
  view: WorkspaceView;
  email: string;
  isAdmin: boolean;
};

const viewContent: Record<WorkspaceView, { title: string; description: string; kicker: string }> = {
  overview: {
    title: "Your workspace",
    description: "A clear view of your GitHub connection, workflow activity, and AI credits.",
    kicker: "OVERVIEW",
  },
  assistant: {
    title: "FLIX AI Chat",
    description: "Ask about GitHub Actions, workflow source, errors, or safe automation approaches.",
    kicker: "AI ASSISTANT",
  },
  generator: {
    title: "Workflow Generator",
    description: "Describe a supported automation task, then review and edit the YAML before saving.",
    kicker: "CREATE",
  },
  repositories: {
    title: "GitHub repositories",
    description: "Browse repositories available to the GitHub account you connected.",
    kicker: "YOUR GITHUB",
  },
  files: {
    title: "Workflow files",
    description: "Browse, compare, edit, validate, and explicitly confirm workflow file changes.",
    kicker: "FILE MANAGER",
  },
  runs: {
    title: "Workflow runs",
    description: "Review run and job status reported by GitHub, inspect logs, or request a dispatch.",
    kicker: "GITHUB ACTIONS",
  },
  activity: {
    title: "Activity history",
    description: "Review account activity recorded by FLIX AI.",
    kicker: "ACCOUNT",
  },
  settings: {
    title: "Account settings",
    description: "Review your account, GitHub connection, AI credits, and sign-in options.",
    kicker: "PREFERENCES",
  },
  admin: {
    title: "Administration",
    description: "Manage accounts and review platform usage. Admin access is checked on the server.",
    kicker: "ADMIN CONSOLE",
  },
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The server returned a response that could not be read.");
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : `The request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload as T;
}

function jsonRequest(method: "POST" | "PUT", body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
}

function splitRepository(fullName: string) {
  const [owner, repo] = fullName.split("/");
  return owner && repo ? { owner, repo } : null;
}

function selectedRepositoryStorageKey(email: string) {
  return `flix-ai-selected-repository:${encodeURIComponent(email.trim().toLowerCase())}`;
}

function storedRepository(key: string) {
  return window.localStorage.getItem(key) ?? "";
}

function useSelectedRepository(email: string) {
  const key = selectedRepositoryStorageKey(email);
  const repository = useSyncExternalStore(
    (onStoreChange) => {
      const onStorage = (event: StorageEvent) => {
        if (event.key === key || event.key === null) onStoreChange();
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener("flix-ai-repository-selection", onStoreChange);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("flix-ai-repository-selection", onStoreChange);
      };
    },
    () => storedRepository(key),
    () => "",
  );

  const selectRepository = useCallback((value: string) => {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new Event("flix-ai-repository-selection"));
  }, [key]);

  return [repository, selectRepository] as const;
}

function StatusBadge({ value }: { value: string | null | undefined }) {
  const label = value || "unknown";
  const className =
    label === "success" || label === "completed" || label === "active"
      ? "badge badge-green"
      : label === "failure" || label === "cancelled" || label === "suspended"
        ? "badge badge-red"
        : "badge badge-purple";
  return <span className={className}>{label.replaceAll("_", " ")}</span>;
}

function WorkspaceHeading({ view, email }: { view: WorkspaceView; email: string }) {
  const copy = viewContent[view];
  return (
    <header className="workspace-heading">
      <div>
        <span className="workspace-kicker">{copy.kicker}</span>
        <h1>{copy.title}</h1>
        <p>{copy.description}</p>
      </div>
      <span className="badge">{email}</span>
    </header>
  );
}

function Panel({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function ErrorNotice({ children }: { children: React.ReactNode }) {
  return <div className="error-notice" role="alert">{children}</div>;
}

function RepoPicker({
  repositories,
  selectedRepository,
  onChange,
  connected,
}: {
  repositories: Repository[];
  selectedRepository: string;
  onChange: (repository: string) => void;
  connected: boolean;
}) {
  if (!connected) {
    return (
      <div className="repo-picker">
        <span className="small-label">REPOSITORY</span>
        <a className="button button-primary button-small" href="/api/github/oauth">
          Connect GitHub
        </a>
      </div>
    );
  }
  if (repositories.length === 0) {
    return <span className="badge">No accessible repositories returned</span>;
  }
  return (
    <div className="repo-picker">
      <label htmlFor="workspace-repository">REPOSITORY</label>
      <select
        className="control-select"
        id="workspace-repository"
        value={selectedRepository}
        onChange={(event) => onChange(event.target.value)}
      >
        {repositories.map((repository) => (
          <option key={repository.full_name} value={repository.full_name}>
            {repository.full_name}
          </option>
        ))}
      </select>
    </div>
  );
}

function OverviewView({
  repositories,
  connected,
  connection,
  credits,
  selectedRepository,
  onRepositoryChange,
}: {
  repositories: Repository[];
  connected: boolean;
  connection: GitHubConnection;
  credits: CreditAccount;
  selectedRepository: string;
  onRepositoryChange: (value: string) => void;
}) {
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    requestJson<{ items: ActivityItem[] }>("/api/activity")
      .then((result) => {
        if (active) setActivity(result.items);
      })
      .catch((caught: unknown) => {
        if (active) setError(messageOf(caught));
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="stack">
      <div className="workspace-grid workspace-grid-3">
        <article className="panel stat-card">
          <span className="stat-label">GitHub connection</span>
          <span className="stat-value">{connected ? "Connected" : "Not connected"}</span>
          <span className="stat-foot">{connected ? `Connected as ${connection?.github_username ?? "GitHub user"}.` : "Connect GitHub to browse your repositories."}</span>
        </article>
        <article className="panel stat-card">
          <span className="stat-label">Accessible repositories</span>
          <span className="stat-value">{connected ? repositories.length : "—"}</span>
          <span className="stat-foot">Reported by GitHub for your connected account.</span>
        </article>
        <article className="panel stat-card">
          <span className="stat-label">AI credits remaining</span>
          <span className="stat-value">{credits ? credits.credits_remaining : "—"}</span>
          <span className="stat-foot">{credits ? `${credits.monthly_limit} credit limit` : "Credit account not available."}</span>
        </article>
      </div>
      <div className="workspace-grid">
        <Panel title="Choose a repository" description="This selection is saved in this browser for the workspace.">
          <RepoPicker
            repositories={repositories}
            selectedRepository={selectedRepository}
            onChange={onRepositoryChange}
            connected={connected}
          />
          {selectedRepository && (
            <p className="list-item-subtitle" style={{ marginTop: 13 }}>
              Current selection: <strong>{selectedRepository}</strong>
            </p>
          )}
        </Panel>
        <Panel title="Recent account activity" description="Events recorded for your account.">
          {error ? (
            <ErrorNotice>{error}</ErrorNotice>
          ) : activity.length === 0 ? (
            <div className="empty-state"><strong>No activity recorded yet</strong>When you use supported account features, recorded events will appear here.</div>
          ) : (
            <div className="list">
              {activity.slice(0, 5).map((item) => (
                <div className="list-item" key={item.id}>
                  <span className="list-item-title">{item.event.replaceAll(".", " ")}</span>
                  <span className="list-item-subtitle">{formatDate(item.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
      <div className="panel">
        <div className="panel-heading">
          <div><h2>Start with a task</h2><p>Use your actual connected services—no sample runs or sample repositories.</p></div>
        </div>
        <div className="row">
          <Link className="button button-primary button-small" href="/dashboard/generator">Generate a workflow</Link>
          <Link className="button button-subtle button-small" href="/dashboard/assistant">Ask FLIX AI</Link>
          <Link className="button button-subtle button-small" href="/dashboard/runs">Monitor runs</Link>
        </div>
      </div>
    </div>
  );
}

function AssistantView({ onCreditsRefresh }: { onCreditsRefresh: () => void }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadedConversationId, setLoadedConversationId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loadingMessages = Boolean(conversationId) && loadedConversationId !== conversationId;

  useEffect(() => {
    let active = true;
    requestJson<{ conversations: Conversation[] }>("/api/ai/conversations")
      .then((result) => {
        if (!active) return;
        setConversations(result.conversations);
        if (!conversationId && result.conversations[0]) {
          setConversationId(result.conversations[0].id);
        }
      })
      .catch((caught: unknown) => {
        if (active) setError(messageOf(caught));
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => { active = false; };
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    let active = true;
    requestJson<{ messages: Message[] }>(
      `/api/ai/conversations?conversation_id=${encodeURIComponent(conversationId)}`,
    )
      .then((result) => {
        if (active) {
          setMessages(result.messages);
          setLoadedConversationId(conversationId);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(messageOf(caught));
          setLoadedConversationId(conversationId);
        }
      });
    return () => { active = false; };
  }, [conversationId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = prompt.trim();
    if (busy || !text) return;
    setError("");
    setBusy(true);
    try {
      const result = await requestJson<{ answer: string; conversationId: string }>(
        "/api/ai/generate",
        jsonRequest("POST", { prompt: text, mode: "chat", ...(conversationId ? { conversationId } : {}) }),
      );
      setPrompt("");
      setConversationId(result.conversationId);
      const [history, list] = await Promise.all([
        requestJson<{ messages: Message[] }>(
          `/api/ai/conversations?conversation_id=${encodeURIComponent(result.conversationId)}`,
        ),
        requestJson<{ conversations: Conversation[] }>("/api/ai/conversations"),
      ]);
      setMessages(history.messages);
      setConversations(list.conversations);
      onCreditsRefresh();
    } catch (caught) {
      setError(messageOf(caught));
      onCreditsRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat-layout">
      <aside className="chat-history" aria-label="Conversation history">
        <div className="chat-history-title">
          <span>CONVERSATIONS</span>
          <button
            className="button button-subtle button-small"
            onClick={() => { setConversationId(""); setMessages([]); setLoadedConversationId(""); setError(""); }}
            type="button"
          >
            New chat
          </button>
        </div>
        <div className="conversation-list">
          {loadingList ? <span className="list-item-subtitle">Loading saved conversations…</span> : null}
          {!loadingList && conversations.length === 0 ? (
            <span className="list-item-subtitle">Your saved conversations will appear here.</span>
          ) : null}
          {conversations.map((conversation) => (
            <button
              aria-current={conversation.id === conversationId ? "true" : undefined}
              className={`conversation-button${conversation.id === conversationId ? " active" : ""}`}
              key={conversation.id}
              onClick={() => { setConversationId(conversation.id); setError(""); }}
              type="button"
              title={conversation.title}
            >
              {conversation.title || "Untitled conversation"}
            </button>
          ))}
        </div>
      </aside>
      <section className="chat-main">
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="messages" aria-live="polite">
          {loadingMessages && <div className="empty-state">Loading your saved messages…</div>}
          {!loadingMessages && messages.length === 0 && (
            <div className="empty-state">
              <strong>What would you like to automate?</strong>
              Ask about a workflow, a GitHub Actions error, YAML, or a supported build and test task.
              Avoid sharing credentials or private secrets in prompts.
            </div>
          )}
          {messages.map((message) => (
            <article className={`message${message.role === "user" ? " message-user" : ""}`} key={message.id}>
              <span className="message-role">{message.role === "assistant" ? "FLIX AI" : "YOU"}</span>
              {message.content}
            </article>
          ))}
          {busy && <div className="message"><span className="message-role">FLIX AI</span>Working on your request…</div>}
        </div>
        <form className="chat-compose" onSubmit={submit}>
          <label className="small-label" htmlFor="assistant-prompt">MESSAGE</label>
          <textarea
            className="control-textarea"
            id="assistant-prompt"
            maxLength={4000}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Describe a supported GitHub Actions task…"
            value={prompt}
          />
          <div className="row row-between">
            <span className="list-item-subtitle">Never include API keys, passwords, or token values.</span>
            <button className="button button-primary button-small" disabled={busy || prompt.trim().length < 3} type="submit">
              {busy ? "Sending…" : "Send message"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function WorkflowDraftEditor({
  repository,
  initialPath,
  initialContent,
  originalContent,
  existingSha,
  onCommitted,
}: {
  repository: string;
  initialPath: string;
  initialContent: string;
  originalContent: string;
  existingSha?: string;
  onCommitted: () => void;
}) {
  const [path, setPath] = useState(initialPath);
  const [content, setContent] = useState(initialContent);
  const [baselineContent, setBaselineContent] = useState(originalContent);
  const [baselineSha, setBaselineSha] = useState(existingSha ?? "");
  const [message, setMessage] = useState("Add GitHub Actions workflow");
  const [comparing, setComparing] = useState(false);
  const [pendingSha, setPendingSha] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function save(confirmOverwrite: boolean) {
    const parts = splitRepository(repository);
    if (!parts) {
      setError("Choose a valid repository before saving a workflow.");
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const response = await fetch("/api/github/files", jsonRequest("POST", {
        ...parts,
        path,
        content,
        message,
        confirmOverwrite,
        ...(confirmOverwrite && pendingSha ? { existingSha: pendingSha } : {}),
      }));
      const result = await response.json() as {
        error?: string;
        success?: boolean;
        commitUrl?: string;
        commitSha?: string;
        warning?: string;
        requiresConfirmation?: boolean;
        existingSha?: string;
      };
      if (response.status === 409 && result.requiresConfirmation && result.existingSha) {
        const parts = splitRepository(repository);
        if (!parts) throw new Error("Choose a valid repository before reviewing the current file.");
        const current = await requestJson<{ content: string; sha: string }>(
          `/api/github/files?owner=${encodeURIComponent(parts.owner)}&repo=${encodeURIComponent(parts.repo)}&path=${encodeURIComponent(path)}`,
        );
        setBaselineContent(current.content);
        setBaselineSha(current.sha);
        setPendingSha(current.sha);
        setNotice("The current GitHub version has been loaded. Compare both versions before confirming the overwrite.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? `GitHub rejected the save (${response.status}).`);
      setPendingSha("");
      setNotice(result.warning ?? `Committed to GitHub: ${result.commitSha ?? "commit created"}.`);
      onCommitted();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="workspace-grid">
        <div className="field">
          <label htmlFor="workflow-path">Workflow file path</label>
          <input
            className="control-input"
            id="workflow-path"
            maxLength={180}
            onChange={(event) => {
              setPath(event.target.value);
              setBaselineContent("");
              setBaselineSha("");
              setPendingSha("");
            }}
            value={path}
          />
        </div>
        <div className="field">
          <label htmlFor="workflow-commit-message">Commit message</label>
          <input
            className="control-input"
            id="workflow-commit-message"
            maxLength={200}
            onChange={(event) => setMessage(event.target.value)}
            value={message}
          />
        </div>
      </div>
      <div className="row row-between">
        <span className="list-item-subtitle">
          {baselineSha ? `Loaded GitHub file SHA ${baselineSha.slice(0, 8)}.` : "New workflow draft."}
        </span>
        <button className="button button-subtle button-small" onClick={() => setComparing((value) => !value)} type="button">
          {comparing ? "Hide comparison" : "Compare with loaded version"}
        </button>
      </div>
      {comparing ? (
        <div className="editor-grid">
          <div className="editor-pane">
            <span className="small-label">LOADED VERSION</span>
            <pre className="code-block">{baselineContent || "No existing content. This is a new file."}</pre>
          </div>
          <div className="editor-pane">
            <span className="small-label">YOUR EDITS</span>
            <pre className="code-block">{content || "No content yet."}</pre>
          </div>
        </div>
      ) : (
        <div className="editor-pane">
          <label className="small-label" htmlFor="workflow-content">YAML CONTENT</label>
          <textarea
            className="control-textarea"
            id="workflow-content"
            maxLength={65000}
            onChange={(event) => { setContent(event.target.value); setPendingSha(""); }}
            spellCheck={false}
            value={content}
          />
        </div>
      )}
      {error && <ErrorNotice>{error}</ErrorNotice>}
      {notice && <div className="notice" role="status">{notice}</div>}
      {pendingSha && (
        <div className="info-notice" role="group" aria-label="Confirm workflow overwrite">
          <strong>Overwrite confirmation required.</strong> The current GitHub version has SHA{" "}
          <code>{pendingSha.slice(0, 12)}</code>. Your existing file will not be overwritten until you
          confirm this exact version.
          <div className="row" style={{ marginTop: 10 }}>
            <button className="button button-danger button-small" disabled={busy} onClick={() => void save(true)} type="button">
              {busy ? "Saving…" : "Confirm overwrite and commit"}
            </button>
            <button className="button button-subtle button-small" disabled={busy} onClick={() => setPendingSha("")} type="button">
              Cancel
            </button>
          </div>
        </div>
      )}
      {!pendingSha && (
        <div className="row">
          <button
            className="button button-primary button-small"
            disabled={busy || content.trim().length === 0 || message.trim().length === 0}
            onClick={() => void save(false)}
            type="button"
          >
            {busy ? "Saving…" : "Validate and commit"}
          </button>
          <span className="list-item-subtitle">YAML safety checks run on the server before commit.</span>
        </div>
      )}
    </div>
  );
}

function GeneratorView({
  repository,
  onCreditsRefresh,
  onCommitted,
}: {
  repository: string;
  onCreditsRefresh: () => void;
  onCommitted: () => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [draft, setDraft] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || prompt.trim().length < 3) return;
    setError("");
    setBusy(true);
    try {
      const result = await requestJson<{ yaml?: string; answer: string }>(
        "/api/ai/generate",
        jsonRequest("POST", { prompt: prompt.trim(), mode: "workflow" }),
      );
      if (!result.yaml) throw new Error("The AI response did not contain validated workflow YAML.");
      setDraft(result.yaml);
      setVersion((value) => value + 1);
      onCreditsRefresh();
    } catch (caught) {
      setError(messageOf(caught));
      onCreditsRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Panel title="Describe a supported workflow" description="Examples: run unit tests on pull requests, build a release, or check dependencies on a schedule.">
        <form className="stack" onSubmit={generate}>
          <label className="small-label" htmlFor="workflow-prompt">AUTOMATION TASK</label>
          <textarea
            className="control-textarea"
            id="workflow-prompt"
            maxLength={4000}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Describe what should trigger the workflow and what it should do…"
            value={prompt}
          />
          <div className="row row-between">
            <span className="list-item-subtitle">Generated YAML is checked by the server before it is returned.</span>
            <button className="button button-primary button-small" disabled={busy || prompt.trim().length < 3} type="submit">
              {busy ? "Generating…" : "Generate workflow"}
            </button>
          </div>
        </form>
        {error && <div style={{ marginTop: 12 }}><ErrorNotice>{error}</ErrorNotice></div>}
      </Panel>
      {draft && (
        <Panel title="Review generated workflow" description="Edit the YAML and compare it with its loaded version before committing.">
          <WorkflowDraftEditor
            key={`${repository}:${version}`}
            initialContent={draft}
            initialPath=".github/workflows/ci.yml"
            onCommitted={onCommitted}
            originalContent=""
            repository={repository}
          />
        </Panel>
      )}
    </div>
  );
}

function RepositoryView({
  repositories,
  connected,
  connection,
  error,
  onRefresh,
}: {
  repositories: Repository[];
  connected: boolean;
  connection: GitHubConnection;
  error: string;
  onRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  async function disconnect() {
    setActionError("");
    setBusy(true);
    try {
      await requestJson<{ success: boolean }>("/api/github/disconnect", jsonRequest("POST", {}));
      await onRefresh();
    } catch (caught) {
      setActionError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Panel
        title={connected ? "GitHub is connected" : "Connect GitHub"}
        description="Repository visibility, default branches, and links below are returned by GitHub for your account."
        action={connected
          ? <button className="button button-danger button-small" disabled={busy} onClick={() => void disconnect()} type="button">{busy ? "Disconnecting…" : "Disconnect"}</button>
          : <a className="button button-primary button-small" href="/api/github/oauth">Connect GitHub</a>}
      >
        {connected && connection && (
          <div className="github-identity">
            {connection.avatar_url
              ? <Image alt={`${connection.github_username} avatar`} className="connection-avatar" height={40} src={connection.avatar_url} width={40} />
              : <span className="user-avatar">{connection.github_username.slice(0, 2).toUpperCase()}</span>}
            <div className="list-item-main">
              <span className="list-item-title">{connection.github_username}</span>
              <span className="list-item-subtitle">Connected {formatDate(connection.connected_at)}</span>
            </div>
          </div>
        )}
        {error && <ErrorNotice>{error}</ErrorNotice>}
        {actionError && <ErrorNotice>{actionError}</ErrorNotice>}
        {!connected && !error && (
          <div className="empty-state"><strong>GitHub is not connected</strong>Authorize the FLIX AI OAuth application to see repositories available to your account.</div>
        )}
        {connected && repositories.length === 0 && (
          <div className="empty-state"><strong>No repositories were returned</strong>Check the authorized GitHub account and repository permissions.</div>
        )}
      </Panel>
      {connected && repositories.length > 0 && (
        <div className="workspace-grid">
          {repositories.map((repository) => (
            <article className="panel repo-card" key={repository.full_name}>
              <div className="row row-between">
                <a className="list-item-title" href={repository.html_url} rel="noreferrer" target="_blank">{repository.full_name}</a>
                <span className="badge">{repository.private ? "Private" : "Public"}</span>
              </div>
              <p>{repository.description || "No description provided by GitHub."}</p>
              <span className="list-item-subtitle">Default branch: {repository.default_branch || "Not reported"}</span>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function FilesView({
  repository,
  onCommitted,
}: {
  repository: string;
  onCommitted: () => void;
}) {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedPath, setSelectedPath] = useState("");
  const [file, setFile] = useState<{ path: string; sha: string; content: string } | null>(null);
  const [newDraft, setNewDraft] = useState(false);
  const [error, setError] = useState("");

  async function reloadFiles() {
    const parts = splitRepository(repository);
    if (!parts) return;
    setError("");
    try {
      const result = await requestJson<{ files: string[] }>(
        `/api/github/files?owner=${encodeURIComponent(parts.owner)}&repo=${encodeURIComponent(parts.repo)}`,
      );
      setFiles(result.files);
      setNewDraft(false);
      const pathToLoad = selectedPath && result.files.includes(selectedPath)
        ? selectedPath
        : result.files[0] ?? "";
      setSelectedPath(pathToLoad);
      if (!pathToLoad) {
        setFile(null);
        return;
      }
      const updatedFile = await requestJson<{ path: string; sha: string; content: string }>(
        `/api/github/files?owner=${encodeURIComponent(parts.owner)}&repo=${encodeURIComponent(parts.repo)}&path=${encodeURIComponent(pathToLoad)}`,
      );
      setFile(updatedFile);
    } catch (caught) {
      setError(messageOf(caught));
    }
  }

  useEffect(() => {
    const parts = splitRepository(repository);
    if (!parts) return;
    let active = true;
    requestJson<{ files: string[] }>(
      `/api/github/files?owner=${encodeURIComponent(parts.owner)}&repo=${encodeURIComponent(parts.repo)}`,
    )
      .then((result) => {
        if (!active) return;
        setFiles(result.files);
        if (result.files[0]) setSelectedPath(result.files[0]);
      })
      .catch((caught: unknown) => {
        if (active) setError(messageOf(caught));
      });
    return () => { active = false; };
  }, [repository]);

  useEffect(() => {
    if (!selectedPath || newDraft) return;
    const parts = splitRepository(repository);
    if (!parts) return;
    let active = true;
    requestJson<{ path: string; sha: string; content: string }>(
      `/api/github/files?owner=${encodeURIComponent(parts.owner)}&repo=${encodeURIComponent(parts.repo)}&path=${encodeURIComponent(selectedPath)}`,
    )
      .then((result) => {
        if (active) setFile(result);
      })
      .catch((caught: unknown) => {
        if (active) setError(messageOf(caught));
      });
    return () => { active = false; };
  }, [repository, selectedPath, newDraft]);

  if (!repository) {
    return <div className="empty-state"><strong>Select a repository</strong>Choose a repository from Overview before browsing workflow files.</div>;
  }

  return (
    <div className="stack">
      <Panel
        title={repository}
        description="Only YAML files in .github/workflows are returned by the GitHub API."
        action={
          <div className="row">
            <button className="button button-subtle button-small" onClick={() => { setNewDraft(true); setSelectedPath(""); setFile(null); setError(""); }} type="button">
              New workflow
            </button>
            {files.length > 0 && (
              <select
                aria-label="Select workflow file"
                className="control-select"
                onChange={(event) => { setNewDraft(false); setFile(null); setSelectedPath(event.target.value); }}
                value={newDraft ? "" : selectedPath}
              >
                {files.map((path) => <option key={path} value={path}>{path}</option>)}
              </select>
            )}
          </div>
        }
      >
        {error && <ErrorNotice>{error}</ErrorNotice>}
        {!newDraft && selectedPath && !file && !error && <div className="list-item-subtitle">Loading workflow file from GitHub…</div>}
        {!newDraft && files.length === 0 && !error && (
          <div className="empty-state"><strong>No workflow files found</strong>Create a new workflow file to start, or check repository access.</div>
        )}
      </Panel>
      {newDraft && (
        <Panel title="Create workflow file" description="New files are also validated by the server before commit.">
          <WorkflowDraftEditor
            initialContent=""
            initialPath=".github/workflows/ci.yml"
            onCommitted={() => { void reloadFiles(); onCommitted(); }}
            originalContent=""
            repository={repository}
          />
        </Panel>
      )}
      {!newDraft && file && (
        <Panel title={`Edit ${file.path}`} description={`Loaded from GitHub at SHA ${file.sha}.`}>
          <WorkflowDraftEditor
            key={`${repository}:${file.path}:${file.sha}`}
            existingSha={file.sha}
            initialContent={file.content}
            initialPath={file.path}
            onCommitted={() => { void reloadFiles(); onCommitted(); }}
            originalContent={file.content}
            repository={repository}
          />
        </Panel>
      )}
    </div>
  );
}

function RunsView({
  repository,
  repositories,
}: {
  repository: string;
  repositories: Repository[];
}) {
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<WorkflowRun | null>(null);
  const [jobs, setJobs] = useState<WorkflowJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<number | null>(null);
  const [logs, setLogs] = useState("");
  const [workflowFiles, setWorkflowFiles] = useState<string[]>([]);
  const [workflowPath, setWorkflowPath] = useState("");
  const [dispatchReview, setDispatchReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const repo = repositories.find((item) => item.full_name === repository);
  const parts = splitRepository(repository);
  const owner = parts?.owner ?? "";
  const repositoryName = parts?.repo ?? "";

  async function refreshRuns() {
    if (!parts) {
      setRuns([]);
      return;
    }
    setError("");
    setLoading(true);
    try {
      const result = await requestJson<{ runs: WorkflowRun[] }>(
        `/api/github/runs?owner=${encodeURIComponent(parts.owner)}&repo=${encodeURIComponent(parts.repo)}`,
      );
      setRuns(result.runs);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!owner || !repositoryName) return;
    let active = true;
    requestJson<{ runs: WorkflowRun[] }>(
      `/api/github/runs?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repositoryName)}`,
    )
      .then((result) => { if (active) setRuns(result.runs); })
      .catch((caught: unknown) => { if (active) setError(messageOf(caught)); })
      .finally(() => { if (active) setLoading(false); });
    requestJson<{ files: string[] }>(
        `/api/github/files?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repositoryName)}`,
    )
      .then((result) => {
        if (!active) return;
        setWorkflowFiles(result.files);
        if (result.files[0]) setWorkflowPath(result.files[0]);
      })
      .catch((caught: unknown) => { if (active) setError(messageOf(caught)); });
    return () => { active = false; };
  }, [owner, repositoryName]);

  async function loadJobs(run: WorkflowRun) {
    if (!parts) return;
    setError("");
    setNotice("");
    setSelectedRun(run);
    setSelectedJob(null);
    setLogs("");
    setBusy(true);
    try {
      const result = await requestJson<{ jobs: WorkflowJob[] }>(
        `/api/github/logs?owner=${encodeURIComponent(parts.owner)}&repo=${encodeURIComponent(parts.repo)}&run_id=${run.id}`,
      );
      setJobs(result.jobs);
    } catch (caught) {
      setError(messageOf(caught));
      setJobs([]);
    } finally {
      setBusy(false);
    }
  }

  async function loadJobLogs(job: WorkflowJob) {
    if (!parts || !selectedRun) return;
    setError("");
    setSelectedJob(job.id);
    setBusy(true);
    try {
      const result = await requestJson<{ logs: string }>(
        `/api/github/logs?owner=${encodeURIComponent(parts.owner)}&repo=${encodeURIComponent(parts.repo)}&run_id=${selectedRun.id}&job_id=${job.id}`,
      );
      setLogs(result.logs);
    } catch (caught) {
      setError(messageOf(caught));
      setLogs("");
    } finally {
      setBusy(false);
    }
  }

  async function dispatchWorkflow() {
    if (!parts || !repo || !workflowPath) return;
    const filename = workflowPath.split("/").pop();
    if (!filename) {
      setError("Choose a workflow file returned by GitHub.");
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await requestJson<{ success: boolean }>(
        "/api/github/dispatch",
        jsonRequest("POST", {
          ...parts,
          workflow: filename,
          ref: repo.default_branch,
        }),
      );
      setNotice(`GitHub accepted a dispatch request for ${filename} on ${repo.default_branch}.`);
      setDispatchReview(false);
      await refreshRuns();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!repository) {
    return <div className="empty-state"><strong>Select a repository</strong>Choose a repository from Overview to query GitHub Actions.</div>;
  }

  return (
    <div className="stack">
      <Panel
        title={repository}
        description="Run status and job logs are retrieved from GitHub for your connected account."
        action={<button className="button button-subtle button-small" disabled={loading} onClick={() => void refreshRuns()} type="button">Refresh runs</button>}
      >
        {error && <ErrorNotice>{error}</ErrorNotice>}
        {notice && <div className="notice" role="status">{notice}</div>}
        {loading && <div className="list-item-subtitle">Loading workflow runs reported by GitHub…</div>}
        {!loading && runs.length === 0 && !error && (
          <div className="empty-state"><strong>No workflow runs returned</strong>GitHub has not returned runs for this repository.</div>
        )}
        {runs.length > 0 && (
          <div className="list">
            {runs.map((run) => (
              <article className="list-item" key={run.id}>
                <div className="list-item-main">
                  <span className="list-item-title">{run.name || `Workflow run #${run.run_number}`}</span>
                  <span className="list-item-subtitle">
                    #{run.run_number} · {run.branch || "unknown branch"} · {run.head_sha.slice(0, 8)} · {formatDate(run.created_at)}
                  </span>
                </div>
                <div className="row">
                  <StatusBadge value={run.conclusion || run.status} />
                  <button className="button button-subtle button-small" disabled={busy} onClick={() => void loadJobs(run)} type="button">Jobs / logs</button>
                  <a className="button button-subtle button-small" href={run.html_url} rel="noreferrer" target="_blank">Open on GitHub</a>
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>
      {selectedRun && (
        <Panel title={`Jobs for ${selectedRun.name || `run #${selectedRun.run_number}`}`} description="Logs are downloaded from GitHub and returned only through the authenticated server route.">
          {jobs.length === 0 && !busy && <div className="empty-state">GitHub has not returned jobs for this run.</div>}
          <div className="list">
            {jobs.map((job) => (
              <div className="list-item" key={job.id}>
                <div className="list-item-main">
                  <span className="list-item-title">{job.name}</span>
                  <span className="list-item-subtitle">Started: {formatDate(job.started_at)} · Completed: {formatDate(job.completed_at)}</span>
                </div>
                <div className="row">
                  <StatusBadge value={job.conclusion || job.status} />
                  <button className="button button-subtle button-small" disabled={busy} onClick={() => void loadJobLogs(job)} type="button">
                    {busy && selectedJob === job.id ? "Loading…" : "View logs"}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {logs && <pre className="log-output" aria-label="Redacted GitHub job logs">{logs}</pre>}
          {selectedJob && !logs && error && <ErrorNotice>{error}</ErrorNotice>}
        </Panel>
      )}
      <Panel title="Manual dispatch" description="FLIX AI sends a dispatch request using your GitHub connection and the repository's default branch.">
        {!repo && <div className="info-notice">Repository metadata is not available from the current GitHub response.</div>}
        {workflowFiles.length === 0 ? (
          <div className="empty-state"><strong>No workflow files are available to dispatch</strong>GitHub must return a workflow YAML file in .github/workflows.</div>
        ) : (
          <div className="stack">
            <div className="field">
              <label htmlFor="dispatch-workflow">Workflow file</label>
              <select className="control-select" id="dispatch-workflow" onChange={(event) => setWorkflowPath(event.target.value)} value={workflowPath}>
                {workflowFiles.map((path) => <option key={path} value={path}>{path}</option>)}
              </select>
            </div>
            {repo && <span className="list-item-subtitle">Target ref: {repo.default_branch}</span>}
            {!dispatchReview ? (
              <button className="button button-primary button-small" disabled={!repo || busy || !workflowPath} onClick={() => setDispatchReview(true)} type="button">
                Review dispatch
              </button>
            ) : (
              <div className="info-notice" role="group" aria-label="Confirm workflow dispatch">
                <strong>Confirm dispatch:</strong> {workflowPath} on {repo?.default_branch}.
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="button button-danger button-small" disabled={busy || !repo} onClick={() => void dispatchWorkflow()} type="button">
                    {busy ? "Requesting…" : "Confirm and dispatch"}
                  </button>
                  <button className="button button-subtle button-small" disabled={busy} onClick={() => setDispatchReview(false)} type="button">Cancel</button>
                </div>
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}

function ActivityView() {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    requestJson<{ items: ActivityItem[] }>("/api/activity")
      .then((result) => { if (active) setItems(result.items); })
      .catch((caught: unknown) => { if (active) setError(messageOf(caught)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <Panel title="Your recent activity" description="These are audit events returned for your authenticated account.">
      {error && <ErrorNotice>{error}</ErrorNotice>}
      {loading && <div className="list-item-subtitle">Loading activity…</div>}
      {!loading && items.length === 0 && !error && (
        <div className="empty-state"><strong>No account events yet</strong>Events will appear after supported activity is recorded.</div>
      )}
      <div className="list">
        {items.map((item) => (
          <div className="list-item" key={item.id}>
            <div className="list-item-main"><span className="list-item-title">{item.event.replaceAll(".", " ")}</span><span className="list-item-subtitle">{formatDate(item.created_at)}</span></div>
            <StatusBadge value="recorded" />
          </div>
        ))}
      </div>
    </Panel>
  );
}

function SettingsView({
  email,
  connected,
  connection,
  credits,
  onRepositoriesRefresh,
}: {
  email: string;
  connected: boolean;
  connection: GitHubConnection;
  credits: CreditAccount;
  onRepositoriesRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function disconnect() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await requestJson<{ success: boolean }>("/api/github/disconnect", jsonRequest("POST", {}));
      await onRepositoriesRefresh();
      setNotice("GitHub has been disconnected from this FLIX AI account.");
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-grid">
      <Panel title="Signed-in account">
        <div className="stack">
          <div><span className="small-label">EMAIL</span><p className="list-item-title">{email || "No email returned"}</p></div>
          <Link className="button button-subtle button-small" href="/forgot-password">Reset password</Link>
          <form action="/api/auth/signout" method="post">
            <button className="button button-danger button-small" type="submit">Sign out</button>
          </form>
        </div>
      </Panel>
      <Panel title="GitHub connection" description="Tokens remain server-side and are encrypted before storage.">
        {connected ? (
          <div className="stack">
            <div className="github-identity">
              {connection?.avatar_url
                ? <Image alt={`${connection.github_username} avatar`} className="connection-avatar" height={40} src={connection.avatar_url} width={40} />
                : <span className="user-avatar">{connection?.github_username.slice(0, 2).toUpperCase() ?? "GH"}</span>}
              <div className="list-item-main">
                <span className="list-item-title">{connection?.github_username ?? "GitHub account"}</span>
                <span className="list-item-subtitle">Connected {formatDate(connection?.connected_at)}</span>
              </div>
              <span className="badge badge-green">Connected</span>
            </div>
            <p className="list-item-subtitle">Repository access is provided by the GitHub account authorized for this session.</p>
            <button className="button button-danger button-small" disabled={busy} onClick={() => void disconnect()} type="button">
              {busy ? "Disconnecting…" : "Disconnect GitHub"}
            </button>
          </div>
        ) : (
          <div className="stack">
            <span className="badge">Not connected</span>
            <a className="button button-primary button-small" href="/api/github/oauth">Connect GitHub</a>
          </div>
        )}
        {error && <ErrorNotice>{error}</ErrorNotice>}
        {notice && <div className="notice" role="status">{notice}</div>}
      </Panel>
      <Panel title="AI credits" description="Credits are consumed by successful requests through the configured AI provider.">
        {credits ? (
          <div className="workspace-grid">
            <div className="stat-card"><span className="stat-label">Remaining</span><span className="stat-value">{credits.credits_remaining}</span></div>
            <div className="stat-card"><span className="stat-label">Limit</span><span className="stat-value">{credits.monthly_limit}</span></div>
          </div>
        ) : <div className="empty-state">The credit account could not be loaded. Verify the database migration and account setup.</div>}
      </Panel>
    </div>
  );
}

function AdminView({ isAdmin }: { isAdmin: boolean }) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [page, setPage] = useState(1);
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [defaultCredits, setDefaultCredits] = useState("");
  const [selectedUser, setSelectedUser] = useState<AdminUserDetail | null>(null);
  const [selectedCredits, setSelectedCredits] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    Promise.all([
      requestJson<AdminStats>("/api/admin/stats"),
      requestJson<{ settings: { key: string; value: number; updated_at: string }[] }>("/api/admin/settings"),
    ])
      .then(([statsResult, settingResult]) => {
        if (!active) return;
        setStats(statsResult);
        const setting = settingResult.settings.find((entry) => entry.key === "default_ai_credits");
        if (setting) setDefaultCredits(String(setting.value));
      })
      .catch((caught: unknown) => { if (active) setError(messageOf(caught)); });
    return () => { active = false; };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set("q", query);
    requestJson<{ users: AdminUser[]; truncated: boolean }>(`/api/admin/users?${params}`)
      .then((result) => {
        if (!active) return;
        setUsers(result.users);
        setTruncated(result.truncated);
      })
      .catch((caught: unknown) => { if (active) setError(messageOf(caught)); });
    return () => { active = false; };
  }, [isAdmin, page, query]);

  async function loadUser(userId: string) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await requestJson<AdminUserDetail>(`/api/admin/users/${encodeURIComponent(userId)}`);
      setSelectedUser(result);
      setSelectedCredits(String(result.credits?.credits_remaining ?? 0));
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  async function updateUser(update: { suspended?: boolean; credits?: number }) {
    if (!selectedUser) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await requestJson<{ success: boolean }>(
        "/api/admin/users",
        jsonRequest("POST", { userId: selectedUser.user.id, ...update }),
      );
      setNotice("Account update saved.");
      await loadUser(selectedUser.user.id);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveDefaultCredits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(defaultCredits);
    if (!Number.isInteger(value) || value < 0 || value > 10000) {
      setError("Default credits must be a whole number between 0 and 10,000.");
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await requestJson<{ success: boolean }>(
        "/api/admin/settings",
        jsonRequest("PUT", { key: "default_ai_credits", value }),
      );
      setNotice("Default credits for new accounts were updated.");
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) {
    return <div className="danger-zone"><h3>Administrator access required</h3><p>This account is not in the server-configured administrator allowlist. No admin data was requested.</p></div>;
  }

  return (
    <div className="stack">
      {error && <ErrorNotice>{error}</ErrorNotice>}
      {notice && <div className="notice" role="status">{notice}</div>}
      <div className="workspace-grid workspace-grid-3">
        <article className="panel stat-card"><span className="stat-label">Accounts</span><span className="stat-value">{stats?.users ?? "—"}</span><span className="stat-foot">Profile records returned by the admin API.</span></article>
        <article className="panel stat-card"><span className="stat-label">Workflow activity records</span><span className="stat-value">{stats?.workflows ?? "—"}</span><span className="stat-foot">Recorded workflow create, update, and dispatch events.</span></article>
        <article className="panel stat-card"><span className="stat-label">AI requests</span><span className="stat-value">{stats?.aiRequests ?? "—"}</span><span className="stat-foot">{stats ? `${stats.recentCreditsUsed} credits used in recent usage records.` : "Loading usage statistics…"}</span></article>
      </div>
      {stats?.recentUsageSampled && <div className="info-notice">Recent credit usage is sampled from the 1,000 most recent AI usage records.</div>}
      <Panel title="Default AI credits" description="This setting applies when a new account is created; it does not alter existing account balances.">
        <form className="row" onSubmit={(event) => void saveDefaultCredits(event)}>
          <label className="small-label" htmlFor="default-credits">CREDITS FOR NEW ACCOUNTS</label>
          <input className="control-input" id="default-credits" max={10000} min={0} onChange={(event) => setDefaultCredits(event.target.value)} type="number" value={defaultCredits} />
          <button className="button button-primary button-small" disabled={busy || defaultCredits === ""} type="submit">Save default</button>
        </form>
      </Panel>
      <Panel title="Account management" description="Search and page through Supabase Auth accounts. Select an account to inspect its recorded history.">
        <form className="row" onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(queryInput.trim()); }}>
          <input className="control-input" aria-label="Search users by email" onChange={(event) => setQueryInput(event.target.value)} placeholder="Search email…" value={queryInput} />
          <button className="button button-subtle button-small" type="submit">Search</button>
          {query && <button className="button button-subtle button-small" onClick={() => { setQuery(""); setQueryInput(""); setPage(1); }} type="button">Clear</button>}
        </form>
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="data-table">
            <thead><tr><th>Account</th><th>Created</th><th>Last sign in</th><th>Status</th><th>Details</th></tr></thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.email || user.id}</td>
                  <td>{formatDate(user.created_at)}</td>
                  <td>{formatDate(user.last_sign_in_at)}</td>
                  <td><StatusBadge value={user.suspended_at ? "suspended" : "active"} /></td>
                  <td><button className="button button-subtle button-small" disabled={busy} onClick={() => void loadUser(user.id)} type="button">Inspect</button></td>
                </tr>
              ))}
              {users.length === 0 && <tr><td colSpan={5}>No accounts returned for this page.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <button className="button button-subtle button-small" disabled={page <= 1 || busy} onClick={() => setPage((value) => value - 1)} type="button">Previous</button>
          <span>Page {page}{truncated ? " · more accounts available" : ""}</span>
          <button className="button button-subtle button-small" disabled={!truncated || busy} onClick={() => setPage((value) => value + 1)} type="button">Next</button>
        </div>
      </Panel>
      {selectedUser && (
        <Panel
          title={selectedUser.user.email || selectedUser.user.id}
          description={`Account created ${formatDate(selectedUser.user.created_at)} · Last sign in ${formatDate(selectedUser.user.last_sign_in_at)}`}
          action={<button className="button button-subtle button-small" onClick={() => setSelectedUser(null)} type="button">Close</button>}
        >
          <div className="admin-detail">
            <div className="row">
              <StatusBadge value={selectedUser.user.suspended_at ? "suspended" : "active"} />
              <button
                className={`button button-small ${selectedUser.user.suspended_at ? "button-success" : "button-danger"}`}
                disabled={busy}
                onClick={() => void updateUser({ suspended: !selectedUser.user.suspended_at })}
                type="button"
              >
                {selectedUser.user.suspended_at ? "Restore account" : "Suspend account"}
              </button>
            </div>
            <div className="row">
              <label className="small-label" htmlFor="user-credit-adjustment">AI CREDITS</label>
              <input className="control-input" id="user-credit-adjustment" max={10000} min={0} onChange={(event) => setSelectedCredits(event.target.value)} type="number" value={selectedCredits} />
              <button className="button button-subtle button-small" disabled={busy || !Number.isInteger(Number(selectedCredits))} onClick={() => void updateUser({ credits: Number(selectedCredits) })} type="button">Set credits</button>
              <span className="list-item-subtitle">Remaining: {selectedUser.credits?.credits_remaining ?? "No account"} · Limit: {selectedUser.credits?.monthly_limit ?? "—"}</span>
            </div>
            <AdminHistory title="AI usage" items={selectedUser.aiUsage.map((item) => ({
              id: item.id,
              title: `${item.request_type} · ${item.provider}/${item.model}`,
              detail: `${item.credits_used} credit(s) · ${formatDate(item.created_at)}`,
            }))} />
            <AdminHistory title="Workflow activity" items={selectedUser.workflowActivity.map((item) => ({
              id: item.id,
              title: `${item.action} · ${item.repository_full_name}`,
              detail: `${item.workflow_path} · ${formatDate(item.created_at)}`,
            }))} />
            <AdminHistory title="Audit events" items={selectedUser.auditLogs.map((item) => ({
              id: item.id,
              title: item.event,
              detail: `${JSON.stringify(item.metadata)} · ${formatDate(item.created_at)}`,
            }))} />
          </div>
        </Panel>
      )}
    </div>
  );
}

function AdminHistory({
  title,
  items,
}: {
  title: string;
  items: { id: string; title: string; detail: string }[];
}) {
  return (
    <section className="admin-section">
      <h3>{title}</h3>
      {items.length === 0 ? (
        <span className="list-item-subtitle">No records returned.</span>
      ) : (
        <div className="list">
          {items.map((item) => (
            <div className="list-item" key={item.id}>
              <div className="list-item-main"><span className="list-item-title">{item.title}</span><span className="list-item-subtitle">{item.detail}</span></div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function DashboardWorkspace({ view, email, isAdmin }: Props) {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [connection, setConnection] = useState<GitHubConnection>(null);
  const [selectedRepository, setSelectedRepository] = useSelectedRepository(email);
  const repositoryStorageKey = selectedRepositoryStorageKey(email);
  const [connected, setConnected] = useState(false);
  const [repositoriesLoading, setRepositoriesLoading] = useState(true);
  const [repositoriesError, setRepositoriesError] = useState("");
  const [credits, setCredits] = useState<CreditAccount>(null);
  const [creditsError, setCreditsError] = useState("");

  const refreshRepositories = useCallback(async () => {
    try {
      const result = await requestJson<{ connected: boolean; connection: GitHubConnection; repositories: Repository[] }>("/api/github/repos");
      setConnected(result.connected);
      setConnection(result.connection);
      setRepositories(result.repositories);
      const stored = storedRepository(repositoryStorageKey);
      if (stored && !result.repositories.some((repository) => repository.full_name === stored)) {
        setSelectedRepository(result.repositories[0]?.full_name ?? "");
      } else if (!stored && result.repositories[0]) {
        setSelectedRepository(result.repositories[0].full_name);
      }
    } catch (caught) {
      setRepositoriesError(messageOf(caught));
    } finally {
      setRepositoriesLoading(false);
    }
  }, [repositoryStorageKey, setSelectedRepository]);

  const refreshCredits = useCallback(async () => {
    try {
      const result = await requestJson<{ credits: CreditAccount }>("/api/ai/credits");
      setCredits(result.credits);
    } catch (caught) {
      setCreditsError(messageOf(caught));
    }
  }, []);

  useEffect(() => {
    let active = true;
    requestJson<{ connected: boolean; connection: GitHubConnection; repositories: Repository[] }>("/api/github/repos")
      .then((result) => {
        if (!active) return;
        setConnected(result.connected);
        setConnection(result.connection);
        setRepositories(result.repositories);
        const stored = storedRepository(repositoryStorageKey);
        if (stored && !result.repositories.some((repository) => repository.full_name === stored)) {
          setSelectedRepository(result.repositories[0]?.full_name ?? "");
        } else if (!stored && result.repositories[0]) {
          setSelectedRepository(result.repositories[0].full_name);
        }
      })
      .catch((caught: unknown) => {
        if (active) setRepositoriesError(messageOf(caught));
      })
      .finally(() => {
        if (active) setRepositoriesLoading(false);
      });
    requestJson<{ credits: CreditAccount }>("/api/ai/credits")
      .then((result) => { if (active) setCredits(result.credits); })
      .catch((caught: unknown) => { if (active) setCreditsError(messageOf(caught)); });
    return () => { active = false; };
  }, [repositoryStorageKey, setSelectedRepository]);

  const content = (() => {
    if (view === "overview") {
      return (
        <OverviewView
          connected={connected}
          connection={connection}
          credits={credits}
          onRepositoryChange={setSelectedRepository}
          repositories={repositories}
          selectedRepository={selectedRepository}
        />
      );
    }
    if (view === "assistant") return <AssistantView onCreditsRefresh={() => void refreshCredits()} />;
    if (view === "generator") {
      return (
        <GeneratorView
          onCommitted={() => void refreshRepositories()}
          onCreditsRefresh={() => void refreshCredits()}
          repository={selectedRepository}
        />
      );
    }
    if (view === "repositories") {
      return (
        <RepositoryView
          connected={connected}
          connection={connection}
          error={repositoriesError}
          onRefresh={refreshRepositories}
          repositories={repositories}
        />
      );
    }
    if (view === "files") {
      return <FilesView key={selectedRepository} onCommitted={() => void refreshRepositories()} repository={selectedRepository} />;
    }
    if (view === "runs") return <RunsView key={selectedRepository} repositories={repositories} repository={selectedRepository} />;
    if (view === "activity") return <ActivityView />;
    if (view === "settings") {
      return (
        <SettingsView
          connected={connected}
          connection={connection}
          credits={credits}
          email={email}
          onRepositoriesRefresh={refreshRepositories}
        />
      );
    }
    return <AdminView isAdmin={isAdmin} />;
  })();

  return (
    <>
      <WorkspaceHeading email={email} view={view} />
      {!repositoriesLoading && repositoriesError && view !== "repositories" && (
        <div className="workspace-error"><ErrorNotice>{repositoriesError}</ErrorNotice></div>
      )}
      {creditsError && view !== "settings" && (
        <div className="workspace-error"><ErrorNotice>{creditsError}</ErrorNotice></div>
      )}
      {!repositoriesLoading && ["generator", "files", "runs"].includes(view) && (
        <div className="workspace-context">
          <RepoPicker
            connected={connected}
            onChange={setSelectedRepository}
            repositories={repositories}
            selectedRepository={selectedRepository}
          />
        </div>
      )}
      {content}
    </>
  );
}
