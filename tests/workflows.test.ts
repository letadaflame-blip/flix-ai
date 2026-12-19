import assert from "node:assert/strict";
import test from "node:test";
import { validateWorkflowYaml, workflowFilePathSchema } from "../src/lib/workflows";

const validWorkflow = `name: CI
on:
  push:
jobs:
  test:
    runs-on: ubuntu-latest
    steps: []
`;

test("accepts a parseable workflow with at least one job", () => {
  assert.deepEqual(validateWorkflowYaml(validWorkflow), { valid: true, error: null });
});

test("rejects malformed YAML and workflows without jobs", () => {
  assert.equal(validateWorkflowYaml("jobs: [").valid, false);
  assert.equal(validateWorkflowYaml("name: empty").valid, false);
});

test("rejects prohibited runner remote-access workflows", () => {
  const result = validateWorkflowYaml(`${validWorkflow}\n# RDP access\n`);
  assert.equal(result.valid, false);
  assert.match(result.error ?? "", /remote-access/);
});

test("accepts only safe workflow file paths", () => {
  assert.equal(workflowFilePathSchema.safeParse(".github/workflows/build.yml").success, true);
  assert.equal(workflowFilePathSchema.safeParse(".github/workflows/../secrets.yml").success, false);
  assert.equal(workflowFilePathSchema.safeParse(".github/workflows/build.yaml/extra").success, false);
});
