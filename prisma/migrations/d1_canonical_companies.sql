-- Cloudflare D1 / SQLite 增量迁移脚本：统一企业主表 (MDM) 与猎头双主体关联
-- 执行方式（远程 D1）：
--   npx wrangler d1 execute job-dashboard-db --file=prisma/migrations/d1_canonical_companies.sql --remote

-- 1. 创建统一企业主表 canonical_companies
CREATE TABLE IF NOT EXISTS "canonical_companies" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "canonicalName" TEXT NOT NULL,
    "companyFullName" TEXT,
    "brandName" TEXT,
    "creditCode" TEXT,
    "entityType" TEXT NOT NULL DEFAULT 'employer',
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "lockedFields" TEXT,
    "industry" TEXT,
    "industries" TEXT,
    "scale" TEXT,
    "stage" TEXT,
    "companyType" TEXT,
    "logo" TEXT,
    "welfareList" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "canonical_companies_creditCode_key" ON "canonical_companies"("creditCode");
CREATE INDEX IF NOT EXISTS "canonical_companies_canonicalName_idx" ON "canonical_companies"("canonicalName");
CREATE INDEX IF NOT EXISTS "canonical_companies_companyFullName_idx" ON "canonical_companies"("companyFullName");
CREATE INDEX IF NOT EXISTS "canonical_companies_entityType_idx" ON "canonical_companies"("entityType");

-- 2. 创建企业别名映射表 company_aliases
CREATE TABLE IF NOT EXISTS "company_aliases" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "aliasName" TEXT NOT NULL,
    "aliasType" TEXT NOT NULL DEFAULT 'auto',
    "canonicalId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "company_aliases_canonicalId_fkey" FOREIGN KEY ("canonicalId") REFERENCES "canonical_companies" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "company_aliases_aliasName_key" ON "company_aliases"("aliasName");
CREATE INDEX IF NOT EXISTS "company_aliases_canonicalId_idx" ON "company_aliases"("canonicalId");

-- 3. 为 Company 源明细表新增 canonicalId 外键列与索引
ALTER TABLE "Company" ADD COLUMN "canonicalId" TEXT REFERENCES "canonical_companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "Company_canonicalId_idx" ON "Company"("canonicalId");

-- 4. 为 Job 职位表新增双主体外键列（发布方 canonicalId + 代招甲方 clientCanonicalId）与索引
ALTER TABLE "Job" ADD COLUMN "canonicalId" TEXT REFERENCES "canonical_companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Job" ADD COLUMN "clientCanonicalId" TEXT REFERENCES "canonical_companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "Job_canonicalId_idx" ON "Job"("canonicalId");
CREATE INDEX IF NOT EXISTS "Job_clientCanonicalId_idx" ON "Job"("clientCanonicalId");

-- 5. 为 company_notes 新增 canonicalId 关联列与索引（保留原 companyName 主键向后兼容）
ALTER TABLE "company_notes" ADD COLUMN "canonicalId" TEXT;
CREATE INDEX IF NOT EXISTS "company_notes_canonicalId_idx" ON "company_notes"("canonicalId");
