import type { RuntimeEnvironment } from "./local-preview-mode";

export function isLocalWorkbenchMode(environment: RuntimeEnvironment = process.env) {
  // Desktop and source installations start as a local workbench. An explicit
  // zero keeps the legacy session contract available for compatibility tests.
  return environment.VERIDIA_LOCAL_WORKBENCH !== "0";
}

export function isLocalWorkbenchRequest(host: string | null, origin: string | null) {
  if (!host) return false;
  try {
    const target = new URL(`http://${host}`);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(target.hostname)) return false;
    if (!origin) return true;
    const source = new URL(origin);
    return ["http:", "https:"].includes(source.protocol) && source.host === target.host;
  } catch { return false; }
}
