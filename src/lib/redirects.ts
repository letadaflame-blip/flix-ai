const authReturnPaths = new Set(["/dashboard", "/reset-password/new"]);

export function safeAuthReturnPath(value: string | null) {
  return value && authReturnPaths.has(value) ? value : "/dashboard";
}
