# Windows 原生探针兼容性维护

原生浏览器 Profile census 与 E2E runtime observer 使用 Windows 内部 SPI 布局，只接受明确列出的 Windows x64 Build：26100、26200、26300。新增 26300 的验证机为 Windows 10.0.26300.0 x64；该结果不能推断其他 Build 或 ARM64 兼容。

更改 Build 范围时必须同步维护 TypeScript eligibility、C# census、runtime observer、provider validator、collector validator 及类型声明。禁止扩大为版本区间，或去掉指针/长度/时间边界、held-handle 身份核对、完整库存和退出确认要求。进程快照仍不具有终止授权。

源码修改后，在 Windows x64 上使用项目维护的 Node 工具链运行：

```powershell
node scripts/runtime/build-profile-probe-assets.mjs
```

此工具仅供离线维护，调用系统 .NET Framework x64 C# 编译器，同时重建 census DLL、独立 profile probe EXE 和 collector DLL，更新嵌入字节及源码/二进制 SHA-256。运行时不会编译或自动替换损坏资产。构建回执保存在 `.playwright/native-profile-build/build-*/receipt.json`。

定向验证：

```powershell
npm.cmd exec -- vitest run tests/unit/windows-browser-native-probe.test.ts tests/unit/windows-browser-profile-probe-diagnostics.test.ts tests/unit/runtime-observation-provider-client.test.ts tests/unit/e2e-server-infrastructure.test.ts tests/unit/windows-native-build-compatibility.test.ts
```

`windows-native-build-compatibility` 在支持的本机实际连续执行三次 observer 启动、完整快照、held-root 比对和 EOF 关闭，再验证错误出生时间被拒绝、匹配的测试子进程可关闭、另一个 Profile 的测试子进程仍存活。只操作本测试创建并持有的子进程；不支持的系统明确跳过这些实际验证。证据保存在 `.playwright/native-build-compatibility/`。

通过定向验证后运行项目 HIGH 风险要求的完整门禁。完整 E2E 使用隔离数据库；不要对正式数据库执行重置、迁移或 Seed 来修复探针兼容性问题。
