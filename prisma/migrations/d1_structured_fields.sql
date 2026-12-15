-- Cloudflare D1 / SQLite 增量迁移脚本：结构化解析字段补全（保留全部 Raw JSON 字段）
-- 执行方式（远程 D1）：
--   npx wrangler d1 execute job-dashboard-db --file=prisma/migrations/d1_structured_fields.sql --remote
-- 执行方式（本地 SQLite）：
--   npx prisma db push

-- 1. Job 职位表新增源平台猎头标记与详情状态字段
ALTER TABLE "Job" ADD COLUMN "isSourceHeadhunter" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN "hasDetail" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN "detailFetchedAt" DATETIME;
CREATE INDEX IF NOT EXISTS "Job_platform_hasDetail_idx" ON "Job"("platform", "hasDetail");

-- 2. Company 单平台公司表新增工商/简介/作息/在招数字段
ALTER TABLE "Company" ADD COLUMN "address" TEXT;
ALTER TABLE "Company" ADD COLUMN "legalPerson" TEXT;
ALTER TABLE "Company" ADD COLUMN "registeredCapital" TEXT;
ALTER TABLE "Company" ADD COLUMN "establishmentDate" TEXT;
ALTER TABLE "Company" ADD COLUMN "businessStatus" TEXT;
ALTER TABLE "Company" ADD COLUMN "description" TEXT;
ALTER TABLE "Company" ADD COLUMN "workTime" TEXT;
ALTER TABLE "Company" ADD COLUMN "activeJobsCount" INTEGER;

-- 3. CanonicalCompany 统一企业主表新增融合工商/简介/作息/在招数字段
ALTER TABLE "canonical_companies" ADD COLUMN "address" TEXT;
ALTER TABLE "canonical_companies" ADD COLUMN "legalPerson" TEXT;
ALTER TABLE "canonical_companies" ADD COLUMN "registeredCapital" TEXT;
ALTER TABLE "canonical_companies" ADD COLUMN "establishmentDate" TEXT;
ALTER TABLE "canonical_companies" ADD COLUMN "businessStatus" TEXT;
ALTER TABLE "canonical_companies" ADD COLUMN "description" TEXT;
ALTER TABLE "canonical_companies" ADD COLUMN "workTime" TEXT;
ALTER TABLE "canonical_companies" ADD COLUMN "activeJobsCount" INTEGER;
