import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const fixture = vi.hoisted(() => ({ runtime: vi.fn(), session: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); } }));
vi.mock("@/lib/local-runtime", () => ({ ensureLocalRuntime: fixture.runtime }));
vi.mock("@/lib/auth", () => ({ getSession: fixture.session }));
vi.mock("@/components/LegacySetupScreen", () => ({ default: () => null }));
vi.mock("@/components/LegacyActivationScreen", () => ({ default: () => null }));
vi.mock("@/components/LocalLoginScreen", () => ({ default: () => null }));
import SetupPage from "@/app/setup/page";
import ActivatePage from "@/app/activate/page";
import LoginPage from "@/app/login/page";

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllEnvs());
describe("默认工作台入口", () => {
  it.each([["setup", SetupPage], ["activate", ActivatePage]] as const)("未配置账号时 /%s 直接进入工作台", (_, page) => {
    vi.stubEnv("VERIDIA_LOCAL_WORKBENCH", undefined);
    expect(() => page()).toThrow("REDIRECT:/dashboard");
  });
  it("本机工作台用户访问旧登录地址时直接进入", async () => {
    fixture.session.mockResolvedValue({ loginRequired: false });
    await expect(LoginPage()).rejects.toThrow("REDIRECT:/dashboard");
  });
  it.each([SetupPage, ActivatePage])("显式兼容模式保留原入口", page => {
    vi.stubEnv("VERIDIA_LOCAL_WORKBENCH", "0");
    expect(() => page()).not.toThrow();
  });
});
