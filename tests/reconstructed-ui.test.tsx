import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import HomePage from "../src/app/page";
import { DashboardWorkspace } from "../src/components/dashboard-workspace";

test("landing page includes the documented FLIX AI headline and auth entry points", () => {
  const html = renderToStaticMarkup(createElement(HomePage));
  assert.match(html, /Build GitHub/);
  assert.match(html, /Workflows/);
  assert.match(html, /With AI/);
  assert.match(html, /href="\/signup"/);
  assert.match(html, /href="\/signin"/);
  assert.match(html, /Review every change/);
});

test("each dashboard view renders its intended heading without sample backend content", () => {
  const views = [
    ["overview", "Your workspace"],
    ["assistant", "FLIX AI Chat"],
    ["generator", "Workflow Generator"],
    ["repositories", "GitHub repositories"],
    ["files", "Workflow files"],
    ["runs", "Workflow runs"],
    ["activity", "Activity history"],
    ["settings", "Account settings"],
    ["admin", "Administration"],
  ] as const;

  for (const [view, heading] of views) {
    const html = renderToStaticMarkup(
      createElement(DashboardWorkspace, { view, email: "member@example.test", isAdmin: false }),
    );
    assert.ok(html.includes(heading), `${view} should render its page heading`);
    if (view === "admin") {
      assert.match(html, /Administrator access required/);
      assert.doesNotMatch(html, /Platform statistics/);
    }
  }
});
