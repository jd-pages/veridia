import { describe, expect, it } from "vitest";
import { isLocalWorkbenchMode, isLocalWorkbenchRequest } from "@/lib/local-workbench-mode";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const { localWorkbenchEnabled } = createRequire(import.meta.url)("../../desktop/local-workbench.cjs");

describe("本机免登录工作台", () => {
  it("只有明确启用才生效", () => {
    expect(isLocalWorkbenchMode({})).toBe(false);
    expect(isLocalWorkbenchMode({ VERIDIA_LOCAL_WORKBENCH: "true" })).toBe(false);
    expect(isLocalWorkbenchMode({ VERIDIA_LOCAL_WORKBENCH: "1" })).toBe(true);
  });
  it.each(["localhost:3100", "127.0.0.1:3100", "[::1]:3100"])("接受回环主机 %s", host => {
    expect(isLocalWorkbenchRequest(host, null)).toBe(true);
    expect(isLocalWorkbenchRequest(host, `http://${host}`)).toBe(true);
  });
  it.each([null, "localhost.evil.example", "192.168.1.1:3100", "bad host"])("拒绝其他主机 %s", host => expect(isLocalWorkbenchRequest(host, null)).toBe(false));
  it("桌面开关只读取本机显式布尔设置", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "veridia-workbench-test-"));
    try {
      expect(localWorkbenchEnabled(root)).toBe(false);
      fs.mkdirSync(path.join(root, "config"));
      const file = path.join(root, "config", "local-workbench.json");
      fs.writeFileSync(file, '{"enabled":"true"}');expect(localWorkbenchEnabled(root)).toBe(false);
      fs.writeFileSync(file, '{"enabled":true}');expect(localWorkbenchEnabled(root)).toBe(true);
      fs.writeFileSync(file, '{bad');expect(localWorkbenchEnabled(root)).toBe(false);
    } finally {
      const file = path.join(root, "config", "local-workbench.json");
      if (fs.existsSync(file)) fs.unlinkSync(file);
      if (fs.existsSync(path.join(root, "config"))) fs.rmdirSync(path.join(root, "config"));
      fs.rmdirSync(root);
    }
  });
});
