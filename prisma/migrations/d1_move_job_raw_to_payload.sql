-- 无损迁移脚本：将 Job.rawData / Job.rawData2 从 Job 主表迁移至 job_detail_payloads 冷附表
-- 适用于 SQLite >= 3.35.0（本机 SQLite 3.45+ 及 Cloudflare D1 均支持）
-- 注意：执行前建议先备份 dev.db！
--
-- 本地 SQLite 执行示例：
--   sqlite3 prisma/dev.db < prisma/migrations/d1_move_job_raw_to_payload.sql
--   sqlite3 prisma/dev.db "VACUUM;"   # 物理收缩数据库文件体积（约可释放 ~140MB 空闲页）
--
-- 远程 Cloudflare D1 执行示例：
--   npx wrangler d1 execute job-dashboard-db --file=prisma/migrations/d1_move_job_raw_to_payload.sql --remote

-- 1. 兜底补建缺失的 job_detail_payloads 记录（若存在尚未建附表的 Job 行）
INSERT INTO "job_detail_payloads" ("id", "jobRecordId", "rawData", "rawData2", "createdAt", "updatedAt")
SELECT
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  j."id",
  j."rawData",
  j."rawData2",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Job" j
LEFT JOIN "job_detail_payloads" p ON p."jobRecordId" = j."id"
WHERE p."id" IS NULL
  AND (j."rawData" IS NOT NULL OR j."rawData2" IS NOT NULL);

-- 2. 将 Job.rawData / Job.rawData2 无损拷贝到已有 job_detail_payloads 行（保留已有非空内容）
UPDATE "job_detail_payloads"
SET
  "rawData" = COALESCE(
    NULLIF("rawData", ''),
    (SELECT j."rawData" FROM "Job" j WHERE j."id" = "job_detail_payloads"."jobRecordId")
  ),
  "rawData2" = COALESCE(
    NULLIF("rawData2", ''),
    (SELECT j."rawData2" FROM "Job" j WHERE j."id" = "job_detail_payloads"."jobRecordId")
  )
WHERE EXISTS (
  SELECT 1 FROM "Job" j
  WHERE j."id" = "job_detail_payloads"."jobRecordId"
    AND (j."rawData" IS NOT NULL OR j."rawData2" IS NOT NULL)
);

-- 3. 从 Job 主表移除 rawData / rawData2，保持热表轻量清爽
ALTER TABLE "Job" DROP COLUMN "rawData";
ALTER TABLE "Job" DROP COLUMN "rawData2";
