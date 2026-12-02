import { describe, expect, it } from "vitest";
import { isLocalWorkbenchMode, isLocalWorkbenchRequest } from "@/lib/local-workbench-mode";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const { localWorkbenchEnabled, localWorkbenchConfiguration } = createRequire(import.meta.url)("../../desktop/local-workbench.cjs");

describe("本机免登录工作台", () => {
  it("没有本机配置的新安装默认免登录，兼容模式只能显式关闭", () => {
    expect(isLocalWorkbenchMode({})).toBe(true);
    expect(isLocalWorkbenchMode({ VERIDIA_LOCAL_WORKBENCH: "true" })).toBe(true);
    expect(isLocalWorkbenchMode({ VERIDIA_LOCAL_WORKBENCH: "1" })).toBe(true);
    expect(isLocalWorkbenchMode({ VERIDIA_LOCAL_WORKBENCH: "0" })).toBe(false);
  });
  it.each(["localhost:3100", "127.0.0.1:3100", "[::1]:3100"])("接受回环主机 %s", host => {
    expect(isLocalWorkbenchRequest(host, null)).toBe(true);
    expect(isLocalWorkbenchRequest(host, `http://${host}`)).toBe(true);
  });
  it.each([null, "localhost.evil.example", "192.168.1.1:3100", "bad host"])("拒绝其他主机 %s", host => expect(isLocalWorkbenchRequest(host, null)).toBe(false));
  it("未配置或缺少旧开关的桌面安装默认免登录", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "veridia-workbench-test-"));
    try {
      expect(localWorkbenchEnabled(root)).toBe(true);
      fs.mkdirSync(path.join(root, "config"));
      const file = path.join(root, "config", "local-workbench.json");
      fs.writeFileSync(file, '{}');expect(localWorkbenchEnabled(root)).toBe(true);
      fs.writeFileSync(file, '{"enabled":true}');expect(localWorkbenchEnabled(root)).toBe(true);
      fs.writeFileSync(file, '{"enabled":false}');expect(localWorkbenchEnabled(root)).toBe(false);
    } finally {
      const file = path.join(root, "config", "local-workbench.json");
      if (fs.existsSync(file)) fs.unlinkSync(file);
      if (fs.existsSync(path.join(root, "config"))) fs.rmdirSync(path.join(root, "config"));
      fs.rmdirSync(root);
    }
  });
  it("程序本机配置覆盖系统目录，并拒绝指向不存在的数据库", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "veridia-portable-workbench-"));
    const config = path.join(root, "config");const data = path.join(root, "data");const file = path.join(config, "local-workbench.json");
    try {
      fs.mkdirSync(config);fs.mkdirSync(data);
      fs.writeFileSync(file, JSON.stringify({ enabled: true, dataDirectory: root }));
      expect(() => localWorkbenchConfiguration("missing-control-root", root)).toThrow("数据目录无效");
      fs.writeFileSync(path.join(data, "veridia.db"), "owned fixture");
      expect(localWorkbenchConfiguration("missing-control-root", root)).toEqual({ enabled: true, dataDirectory: root });
      fs.writeFileSync(file, JSON.stringify({ enabled: false, dataDirectory: "invalid" }));
      expect(localWorkbenchConfiguration("missing-control-root", root).enabled).toBe(false);
    } finally {
      if (fs.existsSync(file)) fs.unlinkSync(file);
      if (fs.existsSync(path.join(data, "veridia.db"))) fs.unlinkSync(path.join(data, "veridia.db"));
      fs.rmdirSync(config);fs.rmdirSync(data);fs.rmdirSync(root);
    }
  });
});
