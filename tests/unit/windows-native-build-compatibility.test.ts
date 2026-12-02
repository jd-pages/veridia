import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { performance } from "node:perf_hooks";
import { expect, it } from "vitest";
import { captureWindowsRuntime } from "../../scripts/testing/e2e-server-infrastructure.mjs";
import { createPersistentRuntimeProvider } from "../../scripts/testing/runtime-observation-provider-client.mjs";
import { isNativeWindowsProfileProbeSupported, prepareNativeWindowsProfileProbe } from "@/lib/automation/windows-browser-native-probe";

const supported = () => isNativeWindowsProfileProbeSupported();
const recordRoot = path.resolve(".playwright/native-build-compatibility");
for (const run of [1, 2, 3]) it.skipIf(!supported())(`actual supported Windows native census and provider join ${run}`, async () => {
  const wrapper = captureWindowsRuntime(53317).processes.find(row => row.pid === process.pid);
  expect(wrapper).toBeDefined();
  const provider = createPersistentRuntimeProvider({ runId: "native-build-" + randomUUID(), observerId: randomUUID(), wrapperIdentity: wrapper!, port: 53317 });
  let runtime;
  try {
    await provider.ready;
    runtime = await provider.query({ deadlineMs: performance.now() + 15000 });
    expect(runtime.spiCoverage.osBuild).toBe(Number(os.release().split(".")[2]));
    expect(runtime.spiCoverage.inventoryComplete).toBe(true);
    expect(runtime.heldComparisons).toHaveLength(2);
    expect(runtime.heldComparisons.every(row => row.sameHandleLiveAtBothBoundaries && row.snapshotMatchesHeld)).toBe(true);
  } finally {
    const receipt = await provider.stop(performance.now() + 15000);
    expect(receipt.status).toBe("PASSED");expect(receipt.joined).toBe(true);expect(receipt.closeCode).toBe(0);
    fs.mkdirSync(recordRoot, { recursive: true });
    fs.writeFileSync(path.join(recordRoot, randomUUID() + ".json"), JSON.stringify({ build: os.release(), run, coverage: runtime?.spiCoverage, heldComparisons: runtime?.heldComparisons, receipt }, null, 2));
  }
}, 35000);

it.skipIf(!supported())("actual native termination rejects a wrong birth then closes only its captured profile owner", async () => {
  fs.mkdirSync(recordRoot, { recursive: true });
  const profile = path.join(recordRoot, "profile-" + randomUUID());
  const children: ChildProcess[] = [];
  async function start(profilePath: string) {
    const child = spawn(process.execPath, ["-e", "console.log('READY');setInterval(()=>{},1000)", "--", "--user-data-dir=" + profilePath], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    children.push(child);
    await new Promise<void>((resolve, reject) => { child.stdout!.once("data", () => resolve()); child.once("error", reject); child.once("exit", () => reject(new Error("Fixture exited before ready"))); });
    return child;
  }
  try {
    const owned = await start(profile);const other = await start(profile + "-unrelated");
    const executable = prepareNativeWindowsProfileProbe();
    const probe = (terminate?: unknown[]) => spawnSync(executable, [], { encoding: "utf8", windowsHide: true, timeout: 2000,
      input: JSON.stringify({ executablePath: process.execPath, profilePath: profile, ...(terminate ? { terminate } : {}) }) });
    const census = probe();expect(census.error).toBeUndefined();expect(census.status, census.stderr).toBe(0);
    const rows = JSON.parse(census.stdout);expect(rows).toHaveLength(1);expect(rows[0].pid).toBe(owned.pid);
    const wrong = probe([{ ...rows[0], birthStamp: (BigInt(rows[0].birthStamp) + 1n).toString() }]);
    expect(wrong.status).toBe(1);expect(owned.kill(0)).toBe(true);expect(other.kill(0)).toBe(true);
    const closed = new Promise(resolve => owned.once("close", resolve));
    const terminated = probe(rows);expect(terminated.error).toBeUndefined();expect(terminated.status, terminated.stderr).toBe(0);
    await closed;expect(other.kill(0)).toBe(true);
    fs.writeFileSync(path.join(recordRoot, randomUUID() + ".json"), JSON.stringify({ build: os.release(), ownedPid: owned.pid, unrelatedPid: other.pid, invalidBirthRejected: true, capturedOwnerClosed: true, unrelatedStillLive: true }, null, 2));
  } finally {
    await Promise.all(children.map(child => new Promise<void>(resolve => { if (child.exitCode !== null || child.signalCode !== null) return resolve();child.once("close", () => resolve());child.kill(); })));
  }
}, 15000);
