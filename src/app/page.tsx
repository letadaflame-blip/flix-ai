import Link from "next/link";
import React from "react";

const features = [
  {
    icon: "✦",
    title: "Workflows from plain language",
    description:
      "Describe a build, test, deployment, or maintenance task and get a reviewable GitHub Actions workflow.",
  },
  {
    icon: "⌘",
    title: "Your repositories, your access",
    description:
      "Connect your GitHub account and work with repositories that your own account is allowed to access.",
  },
  {
    icon: "◷",
    title: "See real workflow runs",
    description:
      "Review run status and job logs reported by GitHub. FLIX AI does not invent activity or run results.",
  },
];

const steps = [
  ["01", "Connect GitHub", "Authorize your account and choose a repository you can access."],
  ["02", "Describe the task", "Ask for a supported automation workflow or help understanding existing YAML."],
  ["03", "Review before saving", "Inspect, edit, validate, and explicitly confirm workflow file changes."],
];

const faqs = [
  {
    question: "Does FLIX AI run workflows for me?",
    answer:
      "GitHub Actions runs the workflows in your repositories. FLIX AI can display GitHub-reported runs and, when authorized, request a manual workflow dispatch.",
  },
  {
    question: "Can I review changes before they reach GitHub?",
    answer:
      "Yes. Workflow files are shown in an editor with a comparison view. Existing files require an explicit overwrite confirmation, and the server checks the current GitHub file SHA before committing.",
  },
  {
    question: "How are GitHub tokens handled?",
    answer:
      "The OAuth token is stored encrypted on the server and is not returned to browser code. Use a dedicated GitHub OAuth App and keep all server secrets in your hosting provider's secret manager.",
  },
  {
    question: "Can FLIX AI turn a hosted runner into a remote desktop?",
    answer:
      "No. FLIX AI blocks requests for runner-hosted remote desktop or private-network exposure. Use GitHub Actions for bounded automation jobs.",
  },
];

export default function HomePage() {
  return (
    <main className="landing">
      <header className="landing-nav">
        <Link className="brand" href="/" aria-label="FLIX AI home">
          <span className="brand-mark">F</span>
          <span>
            FLIX<span className="brand-ai">AI</span>
          </span>
        </Link>
        <nav className="landing-nav-links" aria-label="Main navigation">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
          <a href="#security">Security</a>
          <Link className="button button-quiet" href="/signin">
            Sign in
          </Link>
          <Link className="button button-primary" href="/signup">
            Get started
          </Link>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="status-dot" /> AI WORKFLOW BUILDER</span>
          <h1>
            Build GitHub
            <br />
            Workflows <span className="gradient-text">With AI.</span>
          </h1>
          <p className="hero-subtitle">
            Connect your GitHub account, describe your automation, and let FLIX AI help build your
            workflows.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary button-large" href="/signup">
              Start building <span aria-hidden="true">→</span>
            </Link>
            <a className="button button-outline button-large" href="#how-it-works">
              See how it works
            </a>
          </div>
          <p className="hero-note">Review every change. You stay in control of your repositories.</p>
        </div>
        <div className="hero-visual" aria-label="Example workflow preview">
          <div className="glow glow-one" />
          <div className="glow glow-two" />
          <div className="preview-window">
            <div className="preview-bar">
              <span className="window-dots"><i /><i /><i /></span>
              <span>ci.yml</span>
              <span className="preview-state">VALID YAML</span>
            </div>
            <div className="preview-content">
              <span className="line-number">1</span><code><b>name:</b> CI</code>
              <span className="line-number">2</span><code />
              <span className="line-number">3</span><code><b>on:</b></code>
              <span className="line-number">4</span><code className="indent"><b>push:</b></code>
              <span className="line-number">5</span><code />
              <span className="line-number">6</span><code><b>jobs:</b></code>
              <span className="line-number">7</span><code className="indent"><b>test:</b></code>
              <span className="line-number">8</span><code className="indent-more"><b>runs-on:</b> ubuntu-latest</code>
              <span className="line-number">9</span><code className="indent-more"><b>steps:</b></code>
              <span className="line-number">10</span><code className="indent-deep">- <b>uses:</b> actions/checkout@v4</code>
              <span className="line-number">11</span><code className="indent-deep">- <b>run:</b> npm test</code>
            </div>
            <div className="preview-footer"><span><span className="status-dot" /> Ready to review</span><span>GitHub Actions</span></div>
          </div>
          <div className="floating-badge"><span>✦</span> Generated for your task</div>
        </div>
        <a className="scroll-cue" href="#features" aria-label="Scroll to features">↓</a>
      </section>

      <section className="trust-strip" aria-label="Platform principles">
        <span>Built for your GitHub account</span>
        <span>✦</span>
        <span>Review-first workflow changes</span>
        <span>✦</span>
        <span>Real GitHub run data</span>
      </section>

      <section className="section section-features" id="features">
        <div className="section-heading">
          <span className="eyebrow">AUTOMATION, MADE CLEAR</span>
          <h2>From an idea to a workflow you can trust.</h2>
          <p>Useful automation starts with clear intent, a careful review, and your approval.</p>
        </div>
        <div className="feature-grid">
          {features.map((feature) => (
            <article className="feature-card" key={feature.title}>
              <span className="feature-icon">{feature.icon}</span>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section how-section" id="how-it-works">
        <div className="section-heading">
          <span className="eyebrow">A SIMPLE WORKFLOW</span>
          <h2>You set the direction.<br />FLIX AI helps with the YAML.</h2>
        </div>
        <div className="steps-grid">
          {steps.map(([number, title, description]) => (
            <article className="step-card" key={number}>
              <span className="step-number">{number}</span>
              <div><h3>{title}</h3><p>{description}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="security-band" id="security">
        <div className="security-mark" aria-hidden="true">◈</div>
        <div>
          <span className="eyebrow">SECURITY IS PART OF THE WORKFLOW</span>
          <h2>Your credentials stay yours.</h2>
          <p>
            Tokens are encrypted server-side. Account data is separated by user. Workflow changes
            use explicit confirmation, and FLIX AI does not generate runner-hosted remote desktops.
          </p>
        </div>
        <Link className="text-link" href="/signup">Build with care <span aria-hidden="true">→</span></Link>
      </section>

      <section className="section faq-section" id="faq">
        <div className="section-heading">
          <span className="eyebrow">GOOD TO KNOW</span>
          <h2>Frequently asked questions.</h2>
        </div>
        <div className="faq-list">
          {faqs.map((item) => (
            <details className="faq-item" key={item.question}>
              <summary>{item.question}<span aria-hidden="true">+</span></summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="closing-cta">
        <span className="eyebrow">MAKE YOUR NEXT WORKFLOW A LITTLE EASIER</span>
        <h2>Ready to automate<br />the thoughtful way?</h2>
        <Link className="button button-primary button-large" href="/signup">
          Create your account <span aria-hidden="true">→</span>
        </Link>
      </section>

      <footer className="landing-footer">
        <Link className="brand" href="/"><span className="brand-mark">F</span><span>FLIX<span className="brand-ai">AI</span></span></Link>
        <span>AI-assisted GitHub automation, with you in control.</span>
        <div><Link href="/signin">Sign in</Link><Link href="/signup">Create account</Link></div>
        <small>© {new Date().getFullYear()} FLIX AI</small>
      </footer>
    </main>
  );
}
