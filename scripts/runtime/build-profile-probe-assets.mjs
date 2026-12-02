// Offline maintenance tool. Never called by a runtime probe or application.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import ts from "typescript";

if (process.platform !== "win32" || process.arch !== "x64") throw new Error("Windows x64 asset build required");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outputRoot = path.join(root, ".playwright", "native-profile-build");
fs.mkdirSync(outputRoot, { recursive: true });
const output = fs.mkdtempSync(path.join(outputRoot, "build-"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const normal = text => text.replace(/\r\n/gu, "\n");
async function load(file) {
  const source = fs.readFileSync(file, "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
}
const censusFile = path.join(root, "lib/automation/windows-browser-profile-census-asset.ts");
const hostFile = path.join(root, "scripts/runtime/windows-browser-profile-probe.cs");
const assetFile = path.join(root, "lib/automation/windows-browser-native-probe-asset.ts");
const census = await load(censusFile);
const argv = await load(path.join(root, "lib/automation/windows-browser-argv-asset.ts"));
const sources = {
  census: normal(census.WINDOWS_BROWSER_PROFILE_CENSUS_SOURCE),
  argv: normal(argv.WINDOWS_BROWSER_ARGV_SOURCE),
  host: normal(fs.readFileSync(hostFile, "utf8")),
};
if (hash(sources.argv) !== argv.WINDOWS_BROWSER_ARGV_SOURCE_SHA256) throw new Error("Argv source hash mismatch");
for (const [name, source] of Object.entries(sources)) fs.writeFileSync(path.join(output, name + ".cs"), source);
const compiler = path.join(process.env.SystemRoot || "C:/Windows", "Microsoft.NET/Framework64/v4.0.30319/csc.exe");
function compile(target, result, names, refs = []) {
  const run = spawnSync(compiler, ["/nologo", "/optimize+", "/platform:x64", "/target:" + target, "/out:" + result,
    ...refs.map(ref => "/reference:" + ref), ...names.map(name => path.join(output, name + ".cs"))], { encoding: "utf8", windowsHide: true });
  if (run.error || run.status !== 0) throw new Error("Offline native asset compilation failed: " + run.stdout + run.stderr);
  const bytes = fs.readFileSync(result);
  if (bytes.subarray(0, 2).toString("ascii") !== "MZ" || bytes.length >= 100000) throw new Error("Unexpected native asset shape");
  return bytes;
}
const library = compile("library", path.join(output, "VeridiaBrowserProfileCensus.dll"), ["census"]);
const executable = compile("exe", path.join(output, "veridia-profile-probe.exe"), ["argv", "census", "host"], ["System.Web.Extensions.dll"]);
const collectorSources = ["scripts/testing/collector-job-scope.cs", "scripts/testing/runtime-observation-native.cs"];
for (const [index, file] of collectorSources.entries()) fs.writeFileSync(path.join(output, `collector-${index}.cs`), normal(fs.readFileSync(path.join(root, file), "utf8")));
const collector = compile("library", path.join(output, "VeridiaCollectorJobScope.dll"), ["collector-0", "collector-1"]);
fs.writeFileSync(path.join(root, "scripts/testing/collector-job-scope-asset.mjs"),
  "// Generated offline by scripts/runtime/build-profile-probe-assets.mjs; no runtime compilation.\n" +
  "export const collectorJobScopeSources = " + JSON.stringify(collectorSources.map(file => ({ file, sha256: hash(normal(fs.readFileSync(path.join(root, file), "utf8"))) })), null, 2) + ";\n" +
  `export const collectorJobScopeSha256 = "${hash(collector)}";\n` +
  `export const collectorJobScopeAssembly = "${collector.toString("base64")}";\n`);
const chunks = bytes => bytes.toString("base64").match(/.{1,100}/gu).map(line => "  " + JSON.stringify(line)).join(",\n");
let text = normal(fs.readFileSync(censusFile, "utf8"));
text = text.replace(/export const WINDOWS_BROWSER_PROFILE_CENSUS_SOURCE_SHA256 = "[a-f0-9]+";/u,
  `export const WINDOWS_BROWSER_PROFILE_CENSUS_SOURCE_SHA256 = "${hash(sources.census)}";`);
text = text.replace(/export const WINDOWS_BROWSER_PROFILE_CENSUS_ASSEMBLY_SHA256 = "[a-f0-9]+";/u,
  `export const WINDOWS_BROWSER_PROFILE_CENSUS_ASSEMBLY_SHA256 = "${hash(library)}";`);
text = text.replace(/export const WINDOWS_BROWSER_PROFILE_CENSUS_ASSEMBLY_BASE64 = \[[\s\S]*?\]\.join\(""\);/u,
  "export const WINDOWS_BROWSER_PROFILE_CENSUS_ASSEMBLY_BASE64 = [\n" + chunks(library) + '\n].join("");');
if (!text.includes(hash(library)) || !text.includes(library.toString("base64").slice(100, 200))) throw new Error("Library regeneration mismatch");
fs.writeFileSync(censusFile, text);
const constants = {
  NATIVE_PROFILE_PROBE_HOST_SOURCE_SHA256: hash(sources.host),
  NATIVE_PROFILE_PROBE_ARGV_SOURCE_SHA256: hash(sources.argv),
  NATIVE_PROFILE_PROBE_CENSUS_SOURCE_SHA256: hash(sources.census),
  NATIVE_PROFILE_PROBE_BINARY_SHA256: hash(executable),
  NATIVE_PROFILE_PROBE_BINARY_BYTES: executable.length,
  NATIVE_PROFILE_PROBE_BINARY_BASE64: executable.toString("base64"),
};
fs.writeFileSync(assetFile, "// Generated offline by scripts/runtime/build-profile-probe-assets.mjs.\n" +
  "// Immutable code only; no runtime compilation or cached observations.\n" +
  Object.entries(constants).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`).join("\n") + "\n");
fs.writeFileSync(path.join(output, "receipt.json"), JSON.stringify({ compiler, output, sources: Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, hash(v)])),
  librarySha256: hash(library), binarySha256: hash(executable), binaryBytes: executable.length, collectorSha256: hash(collector) }, null, 2));
console.log(JSON.stringify({ output, librarySha256: hash(library), binarySha256: hash(executable), binaryBytes: executable.length }));
