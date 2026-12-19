import "server-only";

import { parseDocument } from "yaml";
import { z } from "zod";

export const workflowFilePathSchema = z
  .string()
  .min(1)
  .max(180)
  .regex(/^\.github\/workflows\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.ya?ml$/)
  .refine((path) => !path.includes(".."), "Path traversal is not allowed.");

const prohibitedPatterns = [
  /\brdp\b/i,
  /remote[\s_-]*desktop/i,
  /\btailscale\b/i,
  /\b3389\b/,
  /\btermservice\b/i,
  /fdnytsconnections/i,
  /new-localuser/i,
];

export function validateWorkflowYaml(source: string) {
  if (!source.trim()) return { valid: false, error: "Workflow YAML cannot be empty." };
  if (source.length > 65_000) {
    return { valid: false, error: "Workflow YAML exceeds the 65 KB limit." };
  }
  if (prohibitedPatterns.some((pattern) => pattern.test(source))) {
    return {
      valid: false,
      error: "This workflow requests prohibited runner remote-access functionality.",
    };
  }

  const document = parseDocument(source, { strict: true, uniqueKeys: true });
  if (document.errors.length) {
    return { valid: false, error: "Workflow YAML could not be parsed." };
  }
  const parsed = document.toJS() as unknown;
  if (!parsed || typeof parsed !== "object" || !("jobs" in parsed)) {
    return { valid: false, error: "A GitHub Actions workflow must define at least one job." };
  }
  const jobs = (parsed as { jobs?: unknown }).jobs;
  if (!jobs || typeof jobs !== "object" || Object.keys(jobs).length === 0) {
    return { valid: false, error: "A GitHub Actions workflow must define at least one job." };
  }
  return { valid: true as const, error: null };
}
