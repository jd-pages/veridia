import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import ExcelJS from "exceljs";
import { createHash, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { writeFile } from "node:fs/promises";
import { createMockNote } from "../../lib/mock-data";
import { importedTemplateMetadataFromNotes } from "../../lib/import-task-metadata";
import { normalizeStoreNameForMatch, normalizeStoreTopicForMatch, storeTopicWithHash } from "../../lib/store-topic-config";
import type { ExtractedNote } from "../../lib/types";

const exportHeaders = [
  "登记时间", "渠道", "店铺名称", "客户备注", "买家购买ID", "购买订单号", "购买时间",
  "购买罐数", "参与次数", "发布小红书账号", "小红书发布链接", "购买产品线", "是否符合",
  "客服备注", "互动量", "打款金额", "下次审核时间",
];
const importHeaders = [...exportHeaders.slice(0, 12), "活动月份（必填）", "是否符合", "客服备注"];

function isolatedDatabase() {
  const datasourceUrl = process.env.E2E_DATABASE_URL?.trim();
  if (!datasourceUrl) throw new Error("10月阶梯奖励验收必须使用隔离E2E数据库");
  return new PrismaClient({ datasourceUrl });
}

test("Protected KABRITA_OCTOBER_REWARD_DECOUPLING / KABRITA_17_COLUMN_AUDIT_EXPORT / KABRITA_NEXT_REVIEW_DATE：真实Import审核与XLSX历史快照", async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  expect((await page.request.post("/api/auth/login", { data: { username: "admin", password: "Admin123!" } })).ok()).toBeTruthy();
  const db = isolatedDatabase();
  const suffix = randomUUID();
  const product = await db.product.create({ data: { name: `佳贝艾特10月真实链-${suffix}`, brandName: "佳贝艾特" } });
  const campaign = await db.campaign.create({ data: {
    name: `佳贝艾特10月阶梯验收-${suffix}`, productId: product.id, month: "2026-10", year: 2026,
    contentChannel: "XIAOHONGSHU", startDate: new Date("2026-10-01T00:00:00Z"), endDate: new Date("2026-10-31T23:59:59Z"),
    minImageCount: 2, minBodyLength: 21, bodyRequired: true, publicRequired: true, retentionDays: 30,
    rewardMode: "CONTENT_BASE_PLUS_INTERACTION_TIERS", basicRewardRequired: true, baseRewardAmount: 50,
    products: { create: [{ productId: product.id }] }, interactionRewardTiers: { create: [
      { threshold: 10, amount: 20, sortOrder: 0 }, { threshold: 40, amount: 50, sortOrder: 1 },
    ] },
  } });
  const requiredTopic = `#佳贝10月完整链${suffix}`;
  const storeName = `佳贝艾特10月隔离店-${suffix}`;
  const storeTopic = storeTopicWithHash(storeName);
  let storeTopicRuleId: string | undefined;
  await db.topicRule.create({ data: { scope: "CAMPAIGN", campaignId: campaign.id, brandName: "佳贝艾特", contentChannel: "XIAOHONGSHU",
    ruleType: "MUST_ALL", topic: requiredTopic, exactMatch: true, clickableRequired: true } });
  const globalRules = await db.topicRule.findMany({ where: { scope: "GLOBAL", brandName: "佳贝艾特", status: "ACTIVE", contentChannel: { in: ["XIAOHONGSHU", "ALL"] } } });
  const allowedTopics = [...globalRules.filter((rule) => rule.ruleType !== "FORBIDDEN").map((rule) => rule.topic), requiredTopic, storeTopic];
  const cases = [
    { key: "pass0", total: 0, content: "PASSED", payout: 50, publishedAt: "2026-10-01T02:00:00Z", next: "2026-10-31" },
    { key: "pass9", total: 9, content: "PASSED", payout: 50, publishedAt: "2026-10-01T02:00:00Z", next: "2026-10-31" },
    { key: "pass10", total: 10, content: "PASSED", payout: 70, publishedAt: "2026-10-15T15:30:00Z", next: "2026-11-14" },
    { key: "pass39", total: 39, content: "PASSED", payout: 70, publishedAt: "2026-09-30T16:30:00Z", next: "2026-10-31" },
    { key: "pass40", total: 40, content: "PASSED", payout: 100, publishedAt: "2026-10-01T15:30:00Z", next: "2026-10-31" },
    { key: "fail45", total: 45, content: "FAILED", payout: null, publishedAt: "2026-10-01T02:00:00Z", next: "2026-10-31" },
    { key: "missing", total: null, content: "PASSED", payout: null, publishedAt: "2026-10-01T02:00:00Z", next: "2026-10-31" },
    { key: "unconfirmed", total: null, content: "PASSED", payout: null, publishedAt: "2026-10-01T02:00:00Z", next: "2026-10-31" },
    { key: "noDate", total: 10, content: "PASSED", payout: 70, publishedAt: null, next: null },
    { key: "manualFail", total: 45, content: "PASSED", payout: null, publishedAt: "2026-10-01T02:00:00Z", next: "2026-10-31" },
    { key: "manualPass", total: 45, content: "FAILED", payout: 100, publishedAt: "2026-10-01T02:00:00Z", next: "2026-10-31" },
    { key: "notFound", total: null, content: "NOTE_NOT_FOUND", payout: null, publishedAt: null, next: null },
  ] as const;
  const fixtures = new Map<string, ExtractedNote>();
  let server: Server | undefined;
  let importRecordId: string | undefined;
  const batchIds: string[] = [];
  try {
    const storeRule = await db.storeTopicRule.create({ data: {
      commercePlatform: "JD", storeName, normalizedStoreName: normalizeStoreNameForMatch(storeName), expectedTopic: storeTopic,
      topicEntries: { create: [{ topic: storeTopic, normalizedTopic: normalizeStoreTopicForMatch(storeTopic), topicType: "ACCEPTED" }] },
      // This fixture explicitly exercises required Kabrita store topics. A
      // shared template alone no longer opts any brand into audit.
      brandPolicies: { create: [{ brandName: "佳贝艾特", contentChannel: "XIAOHONGSHU",
        requireStoreTopic: true, useSharedTemplate: true, reviewStatus: "CONFIRMED", managedBy: "ADMIN" }] },
    } });
    storeTopicRuleId = storeRule.id;
    server = createServer((request, response) => {
      const key = new URL(request.url || "/", "http://127.0.0.1").searchParams.get("fixture") || "";
      const payload = fixtures.get(key);
      if (!payload) { response.writeHead(404); response.end(); return; }
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(`<!doctype html><title>佳贝艾特10月隔离样本</title><main data-xhs-page-status="${payload.pageStatus}"><h1>佳贝艾特10月隔离样本</h1></main><script id="mock-extraction-data" type="application/json">${JSON.stringify(payload).replaceAll("<", "\\u003c")}</script>`);
    });
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const source = new ExcelJS.Workbook();
    const sourceSheet = source.addWorksheet("佳贝艾特客户导入");
    sourceSheet.addRow(importHeaders);
    for (const sample of cases) {
      const url = `${origin}/mock/xhs?fixture=${sample.key}&acceptance=${suffix}`;
      const note = createMockNote("passed");
      const topics = (sample.content === "FAILED" ? allowedTopics.filter((topic) => topic !== requiredTopic) : allowedTopics)
        .map((displayText) => ({ ...note.topics[0], displayText, href: `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(displayText)}` }));
      fixtures.set(sample.key, { ...note, url, finalUrl: url, noteId: `october-${suffix}-${sample.key}`, body: "佳贝艾特内容审核真实完整链验证正文".repeat(8), topics,
        imageCount: 3, likeCount: sample.key === "unconfirmed" ? 3 : sample.key === "missing" ? null : sample.total,
        commentCount: ["missing", "unconfirmed"].includes(sample.key) ? 3 : 0,
        favoriteCount: sample.key === "unconfirmed" ? 4 : sample.key === "missing" ? null : 0,
        interactionExtractionStatus: ["missing", "unconfirmed", "notFound"].includes(sample.key) ? "UNAVAILABLE" : "SUCCESS",
        publishedAt: sample.publishedAt, publishedAtRaw: sample.publishedAt, publishedAtSource: "NETWORK_JSON:fixture.note.publish_time",
        pageStatus: sample.content === "NOTE_NOT_FOUND" ? "NOTE_NOT_FOUND" : "NORMAL", isPublic: true });
      sourceSheet.addRow(["2026-10-16 10:00:00", "京东", storeName, `客户备注${sample.key}`,
        `0000-${sample.key}`, `OCT-${suffix}-${sample.key}`, "2026-09-28", "02", "01", `账号${sample.key}`,
        `原分享文案 ${url}`, product.name, "2026-10", "旧源N", `客服备注${sample.key}`]);
    }
    const imported = await page.request.post("/api/import/notes", { multipart: {
      file: { name: `佳贝艾特10月完整链-${suffix}.xlsx`, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(await source.xlsx.writeBuffer()) },
      commit: "true", skipDuplicates: "true",
    } });
    const payload = await imported.json();
    expect(imported.ok(), JSON.stringify(payload)).toBeTruthy();
    importRecordId = payload.data.importRecordId;
    batchIds.push(...payload.data.batchIds);
    expect(payload.data).toMatchObject({ total: cases.length, validCount: cases.length, invalidCount: 0, importedCount: cases.length });
    expect(payload.data.rows).toHaveLength(cases.length);
    for (const row of payload.data.rows) {
      expect(row).toMatchObject({ storeMappingStatus: "MATCHED", storeTopicRuleId, expectedStoreTopics: [storeTopic], requiredStoreTopics: [] });
    }
    await expect.poll(() => db.auditResult.count({ where: { task: { importRecordId } } }), { timeout: 180_000 }).toBe(cases.length);
    await expect.poll(async () => (await db.auditBatch.findMany({ where: { id: { in: batchIds } } }))
      .every((batch) => ["COMPLETED", "COMPLETED_WITH_ERRORS"].includes(batch.status)), { timeout: 30_000 }).toBe(true);
    // A fixed audit date in this isolated fixture makes the distinction from
    // result-bound publication dates independent of the test's execution day.
    await db.auditResult.updateMany({ where: { task: { importRecordId } },
      data: { createdAt: new Date("2026-10-16T02:00:00Z") } });
    const results = await db.auditResult.findMany({ where: { task: { importRecordId } }, include: { task: true, extractionRecord: true, ruleResults: true } });
    const resultByKey = new Map(results.map((result) => [result.task.orderNumber!.split("-").at(-1)!, result]));
    await testInfo.attach("Kabrita October audit diagnostics", { body: Buffer.from(JSON.stringify(results.map((result) => ({
      key: result.task.orderNumber!.split("-").at(-1), autoStatus: result.autoStatus,
      failureReasons: result.failureReasons, ruleSnapshot: result.ruleSnapshot,
      storeTopicStatus: result.storeTopicStatus, ruleResults: result.ruleResults,
    })), null, 2)), contentType: "application/json" });
    for (const sample of cases) {
      const result = resultByKey.get(sample.key)!;
      expect(result, sample.key).toBeTruthy();
      expect(result).toMatchObject({ autoStatus: sample.content, ruleSnapshot: expect.any(String) });
      expect(JSON.parse(result.ruleSnapshot)).toMatchObject({ rewardMode: "CONTENT_BASE_PLUS_INTERACTION_TIERS", baseRewardAmount: 50,
        interactionRewardTiers: [{ threshold: 10, amount: 20 }, { threshold: 40, amount: 50 }] });
      expect(result.extractionRecordId).toBeTruthy();
      expect(result.ruleResults.some((rule) => rule.ruleKey === "KABRITA_BASIC_REWARD")).toBe(false);
      if (sample.content !== "NOTE_NOT_FOUND") {
        expect(result.storeTopicStatus, sample.key).toBe("COMPLIANT");
        expect(result.ruleResults.find((rule) => rule.ruleKey === "STORE_TOPIC"), sample.key)
          .toMatchObject({ passed: true });
      }
      expect(importedTemplateMetadataFromNotes(result.task.notes)!.rawValues.activityMonth).toBe("2026-10");
    }
    const rawMissing = resultByKey.get("missing")!;
    expect(rawMissing).toMatchObject({ likeCount: null, commentCount: 3, favoriteCount: null, interactionTotal: null });
    expect(JSON.parse(rawMissing.extractionRecord!.rawData)).toMatchObject({ likeCount: null, commentCount: 3, favoriteCount: null });
    const unconfirmed = resultByKey.get("unconfirmed")!;
    expect(unconfirmed).toMatchObject({ likeCount: 3, commentCount: 3, favoriteCount: 4, interactionTotal: null, interactionRewardStatus: "PENDING" });
    expect(JSON.parse(unconfirmed.extractionRecord!.rawData)).toMatchObject({ interactionExtractionStatus: "UNAVAILABLE" });
    for (const [key, finalResult] of [["manualFail", "FAILED"], ["manualPass", "PASSED"]] as const) {
      expect((await page.request.post(`/api/results/${resultByKey.get(key)!.id}/review`, { data: { result: finalResult, comment: "独立人工结论验收" } })).status()).toBe(201);
    }
    const exportResponse = await page.request.get(`/api/results/export?format=xlsx&importRecordId=${importRecordId}`);
    expect(exportResponse.ok(), `正式Export状态${exportResponse.status()}`).toBeTruthy();
    const bytes = await exportResponse.body();
    const workbookPath = testInfo.outputPath("VERIDIA_1.1.41_Kabrita_October_fixture.xlsx");
    await writeFile(workbookPath, bytes);
    await testInfo.attach("Kabrita October actual API workbook", { path: workbookPath, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer);
    const sheet = workbook.getWorksheet("佳贝艾特审核结果")!;
    expect(workbook.worksheets).toHaveLength(4);
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual(exportHeaders);
    expect(sheet.columnCount).toBe(17);
    expect(sheet.rowCount).toBe(cases.length + 1);
    const reconciliation: unknown[] = [];
    for (const sample of cases) {
      const result = resultByKey.get(sample.key)!;
      // October fixtures remain historical as the host date advances. Check
      // the independent 30-day boundary against this result's audit time,
      // then require the workbook, API and UI to agree on the actual state.
      const retentionDue = sample.publishedAt ? Date.parse(sample.publishedAt) + 30 * 86_400_000 : null;
      const expectedRetention = sample.content === "NOTE_NOT_FOUND" ? "NOT_REQUIRED" : retentionDue === null ? "UNKNOWN"
        : result.auditedAt.getTime() >= retentionDue ? "SATISFIED" : "PENDING";
      expect(result.retentionStatus, sample.key).toBe(expectedRetention);
      const expectedPayoutState = expectedRetention === "SATISFIED" ? "留存已确认：应付测算，非已付款"
        : "待复核：30天留存尚未确认；应付测算，非已付款";
      const exported = Array.from({ length: cases.length }, (_, index) => sheet.getRow(index + 2))
        .find((row) => row.getCell(6).text === `OCT-${suffix}-${sample.key}`)!;
      expect(exported, sample.key).toBeTruthy();
      expect(exported.getCell(4).text).toBe(`客户备注${sample.key}`);
      expect(exported.getCell(14).text).toBe(`客服备注${sample.key}`);
      expect(exported.getCell(8).text).toBe("02");
      const negative = sample.key === "manualFail" || sample.key === "fail45";
      const conclusion = sample.key === "notFound" ? "N-笔记不存在" : negative ? expect.stringMatching(/^N-/u) : "Y";
      expect(exported.getCell(13).text, sample.key).toEqual(conclusion);
      if (sample.key === "fail45") expect(exported.getCell(13).text).toContain(requiredTopic);
      expect(exported.getCell(15).value, sample.key).toBe(["missing", "unconfirmed"].includes(sample.key) ? "待确认" : sample.total);
      const payout = sample.payout ?? (["missing", "unconfirmed"].includes(sample.key) ? "待确认：互动数据未完整获取" : "不适用：内容审核不合格");
      expect(exported.getCell(16).value, sample.key).toBe(payout);
      if (sample.payout !== null) {
        expect(exported.getCell(16).type).toBe(ExcelJS.ValueType.Number);
        expect(exported.getCell(16).numFmt).toBe("0");
        expect(exported.getCell(16).note, sample.key).toBe(expectedPayoutState);
      }
      const next = sample.next ?? (sample.key === "notFound" ? "不适用" : "发布时间待确认");
      if (sample.next) {
        expect(exported.getCell(17)).toMatchObject({ type: ExcelJS.ValueType.Date, value: new Date(`${sample.next}T00:00:00Z`), numFmt: "yyyy-mm-dd" });
        expect(exported.getCell(17).value).not.toEqual(new Date("2026-11-15T00:00:00Z"));
      } else expect(exported.getCell(17).value).toBe(next);
      const detailResponse = await page.request.get(`/api/results/${result.id}`);
      expect(detailResponse.ok()).toBeTruthy();
      const detail = (await detailResponse.json()).data;
      expect(detail.presentation.kabrita).toMatchObject({
        complianceResult: exported.getCell(13).text, interactionTotal: sample.total,
        payoutAmount: sample.payout, nextReviewAt: next,
      });
      await page.goto(`/results/${result.id}`);
      const view = page.getByLabel("佳贝艾特审核与打款", { exact: true });
      await expect(view).toContainText(`是否符合：${exported.getCell(13).text}`);
      await expect(view).toContainText(`打款金额：${sample.payout === null ? detail.presentation.kabrita.payoutState : `${payout} 元`}`);
      if (sample.payout !== null) {
        await expect(view.getByLabel("打款金额", { exact: true })).toHaveText(`打款金额：${payout} 元`);
        expect(detail.presentation.kabrita.payoutState, sample.key).toBe(expectedPayoutState);
        await expect(view.getByLabel("复核状态", { exact: true })).toContainText(expectedPayoutState);
      }
      await expect(view).toContainText(`下次审核时间：${next}`);
      if (["pass10", "missing", "notFound", "noDate"].includes(sample.key)) {
        await page.screenshot({ path: testInfo.outputPath(`kabrita-${sample.key}-actual-ui.png`), fullPage: true });
      }
      reconciliation.push({ key: sample.key, resultId: result.id, excelRow: exported.number,
        compliance: exported.getCell(13).text, interaction: exported.getCell(15).value,
        payout: exported.getCell(16).value, payoutState: detail.presentation.kabrita.payoutState,
        nextReviewAt: next, uiMatchesDownloadedWorkbook: true });
    }
    const csvResponse = await page.request.get(`/api/results/export?format=csv&importRecordId=${importRecordId}`);
    expect(csvResponse.ok()).toBeTruthy();
    const csvBytes = await csvResponse.body();
    await writeFile(testInfo.outputPath("Kabrita-actual-export.csv"), csvBytes);
    const csv = csvBytes.toString("utf8");
    expect(csv.split("\r\n")[0].replace(/^\uFEFF/u, "").split(",")).toEqual(exportHeaders);
    for (const text of ["N-笔记不存在", "发布时间待确认"]) expect(csv).toContain(text);
    for (const amount of [50, 70, 100]) {
      expect(csv).toMatch(new RegExp(`,${amount},`));
      expect(csv).not.toContain(`${amount}（`);
    }
    await writeFile(testInfo.outputPath("row-reconciliation.json"), JSON.stringify(reconciliation, null, 2));
    const before = results.map(({ id, ruleSnapshot, likeCount, commentCount, favoriteCount, interactionTotal, extractionRecord }) =>
      ({ id, ruleSnapshot, likeCount, commentCount, favoriteCount, interactionTotal, rawData: extractionRecord!.rawData }));
    await db.campaign.update({ where: { id: campaign.id }, data: { baseRewardAmount: 999,
      interactionRewardTiers: { deleteMany: {}, create: [{ threshold: 20, amount: 30, sortOrder: 0 }] } } });
    await db.noteRecord.updateMany({ where: { id: { in: results.map((result) => result.noteId) } }, data: { publishedAt: new Date("2030-01-01T00:00:00Z"), body: "后来的正文" } });
    const historical = await page.request.get(`/api/results/export?format=xlsx&importRecordId=${importRecordId}`);
    expect(historical.ok()).toBeTruthy();
    const historicalWorkbook = new ExcelJS.Workbook();
    await historicalWorkbook.xlsx.load((await historical.body()) as unknown as ExcelJS.Buffer);
    expect(historicalWorkbook.getWorksheet("佳贝艾特审核结果")!.getSheetValues()).toEqual(sheet.getSheetValues());
    const after = await db.auditResult.findMany({ where: { id: { in: results.map((result) => result.id) } }, include: { extractionRecord: true } });
    expect(after.map(({ id, ruleSnapshot, likeCount, commentCount, favoriteCount, interactionTotal, extractionRecord }) =>
      ({ id, ruleSnapshot, likeCount, commentCount, favoriteCount, interactionTotal, rawData: extractionRecord!.rawData })).sort((left, right) => left.id.localeCompare(right.id)))
      .toEqual(before.sort((left, right) => left.id.localeCompare(right.id)));
    expect(await db.auditTask.count({ where: { campaignId: campaign.id } })).toBe(cases.length);
    expect(await db.auditResult.count({ where: { task: { campaignId: campaign.id }, autoStatus: "PENDING_RETENTION" } })).toBe(0);
    const evidencePath = testInfo.outputPath("kabrita-october-evidence.json");
    await writeFile(evidencePath, JSON.stringify({ productId: product.id, campaignId: campaign.id, importRecordId, batchIds,
      resultIds: Object.fromEntries([...resultByKey].map(([key, result]) => [key, result.id])), cases,
      workbookPath, workbookSha256: createHash("sha256").update(bytes).digest("hex"),
      headers: exportHeaders, columns: 17, rows: cases.length, sheets: 4, rawMissingCountsUnchanged: true,
      rewardSnapshotImmutable: true, nextReviewSchedulerCreated: false }, null, 2));
    await testInfo.attach("Kabrita October fixture evidence", { path: evidencePath, contentType: "application/json" });
  } finally {
    server?.closeAllConnections();
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
    const tasks = await db.auditTask.findMany({ where: { campaignId: campaign.id }, select: { id: true, batchId: true } });
    const ids = tasks.map((task) => task.id);
    const results = await db.auditResult.findMany({ where: { auditTaskId: { in: ids } }, select: { id: true, noteId: true } });
    const resultIds = results.map((result) => result.id);
    const noteIds = results.map((result) => result.noteId);
    await db.manualReview.deleteMany({ where: { auditResultId: { in: resultIds } } });
    await db.ruleResult.deleteMany({ where: { auditResultId: { in: resultIds } } });
    await db.auditResult.deleteMany({ where: { id: { in: resultIds } } });
    await db.extractionRecord.deleteMany({ where: { auditTaskId: { in: ids } } });
    await db.auditTask.deleteMany({ where: { id: { in: ids } } });
    await db.auditBatch.deleteMany({ where: { id: { in: tasks.flatMap((task) => task.batchId ? [task.batchId] : []) } } });
    if (importRecordId) await db.importRecord.deleteMany({ where: { id: importRecordId } });
    await db.noteProduct.deleteMany({ where: { noteId: { in: noteIds } } });
    await db.noteRecord.deleteMany({ where: { id: { in: noteIds }, auditResults: { none: {} }, extractions: { none: {} }, noteProducts: { none: {} } } });
    await db.topicRule.deleteMany({ where: { campaignId: campaign.id } });
    await db.campaign.delete({ where: { id: campaign.id } });
    await db.product.delete({ where: { id: product.id } });
    if (storeTopicRuleId) await db.storeTopicRule.delete({ where: { id: storeTopicRuleId } });
    await db.$disconnect();
  }
});
