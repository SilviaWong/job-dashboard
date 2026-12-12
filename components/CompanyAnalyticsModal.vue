<template>
  <el-dialog
    v-model="visible"
    :title="'🏢 ' + (company?.companyName || '企业') + ' · 招聘画像与背调准备'"
    width="84%"
    top="4vh"
    destroy-on-close
    class="company-analytics-modal"
  >
    <div v-if="analysis" class="modal-mode-tabs">
      <el-radio-group v-model="activeModalTab" size="default">
        <el-radio-button value="analytics">📊 招聘画像与趋势</el-radio-button>
        <el-radio-button value="prep">📝 背调与面试准备</el-radio-button>
      </el-radio-group>
    </div>

    <div v-if="analysis && activeModalTab === 'analytics'" class="analytics-container">
      <!-- 头部概览卡片 -->
      <div class="company-header-hero">
        <div class="hero-left">
          <div class="company-title-row">
            <h2 class="company-main-title">{{ analysis.companyName }}</h2>
            <span v-if="!analysis.isAgency && basicInfo.companyFullName && basicInfo.companyFullName !== analysis.companyName" class="company-full-name-sub">
              {{ basicInfo.companyFullName }}
            </span>
          </div>
          <div class="company-meta-tags">
            <el-tag :type="analysis.isAgency ? 'danger' : 'success'" size="small" effect="dark">
              {{ analysis.isAgency ? '🤝 猎头/代招机构' : '🏢 企业直招' }}
            </el-tag>
            <el-tag v-for="p in analysis.platformSources" :key="p" size="small" type="info">{{ p }}</el-tag>
            <el-tag v-if="analysis.isAgency" size="small" type="primary" effect="plain">人力资源服务</el-tag>
            <el-tag v-else-if="basicInfo.industry" size="small" type="primary" effect="plain">{{ basicInfo.industry }}</el-tag>
            <el-tag v-if="!analysis.isAgency && basicInfo.scale" size="small" type="success" effect="plain">{{ basicInfo.scale }}</el-tag>
            <el-tag v-if="!analysis.isAgency && basicInfo.stage" size="small" type="warning" effect="plain">{{ basicInfo.stage }}</el-tag>
            <el-tag v-if="!analysis.isAgency && basicInfo.companyType" size="small" effect="plain">{{ basicInfo.companyType }}</el-tag>
          </div>
        </div>

        <div class="heat-score-badge-card" :style="{ borderColor: heatLevel.color }">
          <div class="heat-score-val" :style="{ color: heatLevel.color }">
            {{ analysis.summary.heatScore }}<span class="heat-unit">分</span>
          </div>
          <div class="heat-score-label">招聘活跃度 · {{ heatLevel.text }}</div>
          <div class="heat-score-desc">{{ heatLevel.tip }}</div>
        </div>
      </div>

      <!-- 企业基础档案与工商信息 -->
      <div v-if="basicInfo.hasAnyBasicInfo || company?.canonicalId || (company?.platformProfiles && company.platformProfiles.length > 0)" class="basic-profile-card">
        <div class="profile-header">
          <div class="profile-title-row">
            <h3 class="profile-section-title">🏢 企业黄金档案与多源对比</h3>
            <span class="profile-sub-title">已按字段权威度融合多平台信息</span>
            <el-tag
              v-if="company?.isLocked || (company?.lockedFields && company.lockedFields.length > 0)"
              size="small"
              type="warning"
              effect="light"
            >
              🔒 已人工锁定
            </el-tag>
          </div>
          <div v-if="company?.canonicalId" style="display: flex; gap: 8px;">
            <el-button size="small" type="primary" plain @click="toggleProfileEdit">
              {{ editingProfile ? '取消编辑' : '✏️ 编辑并锁定档案' }}
            </el-button>
          </div>
        </div>

        <!-- 人工编辑与字段锁定表单 -->
        <div v-if="editingProfile" class="profile-edit-panel">
          <el-form :model="profileForm" label-width="100px" size="small">
            <el-row :gutter="12">
              <el-col :span="12">
                <el-form-item label="企业注册全称">
                  <el-input v-model="profileForm.companyFullName" placeholder="如：北京字节跳动科技有限公司" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="品牌简称">
                  <el-input v-model="profileForm.brandName" placeholder="如：字节跳动" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="统一信用代码">
                  <el-input v-model="profileForm.creditCode" placeholder="18位统一社会信用代码" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="企业招聘类型">
                  <el-select v-model="profileForm.entityType" style="width: 100%;">
                    <el-option label="🏢 企业直招 (employer)" value="employer" />
                    <el-option label="🔀 混合型：直招+代招 (mixed)" value="mixed" />
                    <el-option label="🤝 纯猎头/代招机构 (agency)" value="agency" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="所属行业">
                  <el-input v-model="profileForm.industry" placeholder="如：互联网 / 人工智能" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="人员规模">
                  <el-input v-model="profileForm.scale" placeholder="如：1000-9999人" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="融资阶段">
                  <el-input v-model="profileForm.stage" placeholder="如：已上市 / C轮 / 不需要融资" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="企业性质">
                  <el-input v-model="profileForm.companyType" placeholder="如：民营企业 / 国企 / 外商独资" />
                </el-form-item>
              </el-col>
            </el-row>
            <el-form-item label="防覆盖锁定">
              <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                <el-switch v-model="profileForm.isLocked" active-text="锁定全部字段" inactive-text="按字段锁定" />
                <el-checkbox-group v-if="!profileForm.isLocked" v-model="profileForm.lockedFields">
                  <el-checkbox value="companyFullName">全称</el-checkbox>
                  <el-checkbox value="creditCode">信用代码</el-checkbox>
                  <el-checkbox value="entityType">类型</el-checkbox>
                  <el-checkbox value="industry">行业</el-checkbox>
                  <el-checkbox value="scale">规模</el-checkbox>
                  <el-checkbox value="stage">融资</el-checkbox>
                  <el-checkbox value="companyType">性质</el-checkbox>
                </el-checkbox-group>
              </div>
            </el-form-item>
            <div style="display: flex; justify-content: flex-end; gap: 8px;">
              <el-button size="small" @click="editingProfile = false">取消</el-button>
              <el-button size="small" type="primary" :loading="savingProfile" @click="saveProfile">
                💾 保存并锁定档案
              </el-button>
            </div>
          </el-form>
        </div>

        <!-- 关键属性网格 -->
        <div class="profile-info-grid">
          <!-- 统一社会信用代码 -->
          <div class="profile-info-item credit-code-item" v-if="basicInfo.creditCode">
            <span class="item-label">统一社会信用代码</span>
            <div class="item-value-box">
              <span class="code-font">{{ basicInfo.creditCode }}</span>
              <el-button 
                size="small" 
                text 
                type="primary" 
                class="copy-code-btn"
                @click="copyCreditCode(basicInfo.creditCode)"
              >
                📋 复制
              </el-button>
            </div>
          </div>

          <!-- 企业性质 -->
          <div class="profile-info-item" v-if="basicInfo.companyType">
            <span class="item-label">企业性质</span>
            <span class="item-value">{{ basicInfo.companyType }}</span>
          </div>

          <!-- 所属行业 -->
          <div class="profile-info-item" v-if="basicInfo.industry">
            <span class="item-label">所属行业</span>
            <span class="item-value">{{ basicInfo.industry }}</span>
          </div>

          <!-- 企业规模 -->
          <div class="profile-info-item" v-if="basicInfo.scale">
            <span class="item-label">人员规模</span>
            <span class="item-value">{{ basicInfo.scale }}</span>
          </div>

          <!-- 融资阶段 -->
          <div class="profile-info-item" v-if="basicInfo.stage">
            <span class="item-label">融资阶段</span>
            <span class="item-value">{{ basicInfo.stage }}</span>
          </div>

          <!-- 企业官方全称 -->
          <div class="profile-info-item" v-if="basicInfo.companyFullName && basicInfo.companyFullName !== analysis.companyName">
            <span class="item-label">企业注册全称</span>
            <span class="item-value font-medium">{{ basicInfo.companyFullName }}</span>
          </div>

          <!-- 法定代表人 -->
          <div class="profile-info-item" v-if="basicInfo.legalPerson">
            <span class="item-label">法定代表人</span>
            <span class="item-value">{{ basicInfo.legalPerson }}</span>
          </div>

          <!-- 注册资本 -->
          <div class="profile-info-item" v-if="basicInfo.registeredCapital">
            <span class="item-label">注册资本</span>
            <span class="item-value">{{ basicInfo.registeredCapital }}</span>
          </div>

          <!-- 成立时间 -->
          <div class="profile-info-item" v-if="basicInfo.establishmentDate">
            <span class="item-label">成立时间</span>
            <span class="item-value">{{ basicInfo.establishmentDate }}</span>
          </div>

          <!-- 办公/注册地址 -->
          <div class="profile-info-item full-width" v-if="basicInfo.address">
            <span class="item-label">办公/注册地址</span>
            <span class="item-value">{{ basicInfo.address }}</span>
          </div>
        </div>

        <!-- 已归并的历史别名 -->
        <div v-if="company?.aliases && company.aliases.length > 1" class="profile-aliases-block">
          <span class="aliases-label">🏷️ 已归并历史别名 ({{ company.aliases.length }})：</span>
          <el-tag
            v-for="(al, idx) in company.aliases"
            :key="idx"
            size="small"
            type="info"
            effect="plain"
            style="margin-right: 6px; margin-bottom: 4px;"
          >
            {{ al }}
          </el-tag>
        </div>

        <!-- 多平台原始档案差异对比表 -->
        <div v-if="company?.platformProfiles && company.platformProfiles.length > 0" class="multi-platform-compare-block">
          <div class="multi-platform-header">
            <span class="multi-platform-title">📊 多平台原始档案对比（共保留 {{ company.platformProfiles.length }} 条平台采集源）</span>
            <el-button size="small" link type="primary" @click="showPlatformCompare = !showPlatformCompare">
              {{ showPlatformCompare ? '收起对比 ▴' : '展开对比 ▾' }}
            </el-button>
          </div>
          <el-table
            v-show="showPlatformCompare"
            :data="company.platformProfiles"
            size="small"
            border
            stripe
            style="width: 100%; margin-top: 8px;"
          >
            <el-table-column prop="platform" label="来源平台" width="95">
              <template #default="{ row }">
                <el-tag size="small" effect="plain">{{ row.platform }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="richnessLabel" label="采集层级" width="105" />
            <el-table-column prop="companyFullName" label="平台采集名称" min-width="150">
              <template #default="{ row }">
                {{ row.companyFullName || row.companyName || '-' }}
              </template>
            </el-table-column>
            <el-table-column prop="industry" label="行业" width="110">
              <template #default="{ row }">{{ row.industry || '-' }}</template>
            </el-table-column>
            <el-table-column prop="scale" label="规模" width="105">
              <template #default="{ row }">{{ row.scale || '-' }}</template>
            </el-table-column>
            <el-table-column prop="stage" label="融资阶段" width="100">
              <template #default="{ row }">{{ row.stage || '-' }}</template>
            </el-table-column>
            <el-table-column prop="companyType" label="企业性质" width="95">
              <template #default="{ row }">{{ row.companyType || '-' }}</template>
            </el-table-column>
            <el-table-column prop="creditCode" label="信用代码" width="165">
              <template #default="{ row }">{{ row.creditCode || '-' }}</template>
            </el-table-column>
          </el-table>
        </div>

        <!-- 福利待遇 -->
        <div v-if="basicInfo.welfare && basicInfo.welfare.length" class="profile-welfare-block">
          <div class="welfare-label">
            <span>🎁 企业福利待遇 ({{ basicInfo.welfare.length }} 项 · 多平台并集)</span>
          </div>
          <div class="welfare-tags-row">
            <el-tag
              v-for="(w, idx) in basicInfo.welfare"
              :key="idx"
              size="small"
              type="success"
              effect="light"
              class="welfare-pill"
            >
              {{ w }}
            </el-tag>
          </div>
        </div>

        <!-- 公司介绍 -->
        <div v-if="basicInfo.description" class="profile-desc-block">
          <div class="desc-header">
            <span class="desc-label">📖 公司介绍</span>
            <el-button 
              v-if="basicInfo.description.length > 200" 
              size="small" 
              link 
              type="primary" 
              @click="toggleDesc"
            >
              {{ descExpanded ? '收起 ▴' : '展开全部 ▾' }}
            </el-button>
          </div>
          <div 
            class="desc-content" 
            :class="{ 'is-collapsed': !descExpanded && basicInfo.description.length > 200 }"
          >
            {{ basicInfo.description }}
          </div>
        </div>
      </div>

      <!-- 招聘数据与趋势画像分界标题与平台切换 -->
      <div class="section-divider-bar">
        <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; flex-wrap: wrap; gap: 10px;">
          <div>
            <span class="divider-title">📊 招聘画像与趋势分析</span>
            <span class="divider-sub">基于全网多渠道爬取岗位的综合统计分析</span>
          </div>

          <!-- 平台筛选切换条 -->
          <div class="platform-filter-wrapper">
            <span style="font-size: 13px; color: #475569; font-weight: 500; margin-right: 6px;">🎯 按平台分析数据：</span>
            <el-radio-group v-model="selectedPlatform" size="small">
              <el-radio-button value="all">
                🌐 全渠道汇总 ({{ company?.jobs?.length || 0 }})
              </el-radio-button>
              <el-radio-button 
                v-for="item in analysis.platformDist" 
                :key="item.platform" 
                :value="item.platform"
              >
                {{ item.platform }} ({{ item.total }}<span v-if="analysis.isAgency && item.headhunter > 0"> · {{ item.headhunter }}代招</span>)
              </el-radio-button>
            </el-radio-group>
          </div>
        </div>
      </div>

      <!-- KPI 数据矩阵 -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-title">存量在招职位</span>
          <span class="kpi-num primary">{{ analysis.summary.totalJobs }}</span>
          <span class="kpi-sub">{{ selectedPlatform === 'all' ? '全渠道有效岗位' : selectedPlatform + ' 渠道岗位' }}</span>
        </div>
        <div class="kpi-card" v-if="analysis.isAgency">
          <span class="kpi-title">招聘性质构成</span>
          <span class="kpi-num" style="color: #c2185b;">{{ analysis.summary.headhunterJobs }} 岗代招</span>
          <span class="kpi-sub">代招占比 {{ analysis.summary.headhunterRatio }}%<span v-if="analysis.summary.directJobs > 0"> · 直招 {{ analysis.summary.directJobs }}</span></span>
        </div>
        <div class="kpi-card">
          <span class="kpi-title">近 30 天新发</span>
          <span class="kpi-num warning">{{ analysis.summary.recent30d }}</span>
          <span class="kpi-sub">占总职位 {{ analysis.summary.heatScore }}%</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-title">7 天内黄金新发</span>
          <span class="kpi-num success">{{ analysis.summary.recent7d }}</span>
          <span class="kpi-sub">建议抓紧投递</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-title">平均薪资区间</span>
          <span class="kpi-num accent" v-if="analysis.summary.avgSalaryMin !== null">
            {{ analysis.summary.avgSalaryMin }}~{{ analysis.summary.avgSalaryMax }}K
          </span>
          <span class="kpi-num text-muted" v-else>面议为主</span>
          <span class="kpi-sub">均值 {{ analysis.summary.avgSalaryMid ? analysis.summary.avgSalaryMid + 'K' : '-' }}</span>
        </div>
      </div>

      <!-- 趋势折线图 (Full Width) -->
      <div class="chart-section">
        <div class="chart-card">
          <div class="chart-header">
            <h4 class="chart-title">📈 月度招聘趋势 (新发岗位走势)</h4>
            <span class="chart-sub">基于职位初次发现时间 (firstSeen) 统计，展现企业扩招/缩招节奏</span>
          </div>
          <ClientOnly>
            <v-chart class="chart trend-line-chart" :option="monthlyTrendOption" autoresize />
          </ClientOnly>
        </div>
      </div>

      <!-- 薪资与经验分布 (Two Columns) -->
      <div class="two-charts-row">
        <!-- 薪资分布 -->
        <div class="chart-card">
          <h4 class="chart-title">💰 岗位薪资分布</h4>
          <ClientOnly>
            <v-chart class="chart" :option="salaryDistOption" autoresize />
          </ClientOnly>
        </div>

        <!-- 经验要求分布 -->
        <div class="chart-card">
          <h4 class="chart-title">🎓 经验要求比例</h4>
          <ClientOnly>
            <v-chart class="chart" :option="expDistOption" autoresize />
          </ClientOnly>
        </div>
      </div>

      <!-- 高频技能与热门岗位 -->
      <div class="two-charts-row">
        <!-- 核心技能标签 -->
        <div class="info-card">
          <h4 class="chart-title">🏷️ 高频技术栈与技能需求 (Top 20)</h4>
          <div class="skills-cloud-tags">
            <el-tag
              v-for="(t, idx) in analysis.topTags"
              :key="idx"
              size="default"
              :type="idx < 5 ? 'danger' : (idx < 10 ? 'warning' : 'primary')"
              effect="light"
              class="tech-tag"
            >
              {{ t.tag }} <span class="tag-badge">{{ t.count }}</span>
            </el-tag>
            <span v-if="!analysis.topTags.length" class="text-muted">暂未提取到足够技术标签</span>
          </div>
        </div>

        <!-- 热门招聘岗位名称 -->
        <div class="info-card">
          <h4 class="chart-title">📋 主要在招岗位名称 (Top 10)</h4>
          <div class="roles-list">
            <div v-for="(r, idx) in analysis.topTitles" :key="idx" class="role-item">
              <span class="role-rank" :class="{ 'top-3': idx < 3 }">{{ idx + 1 }}</span>
              <span class="role-name" :title="r.title">{{ r.title }}</span>
              <span class="role-count">{{ r.count }} 个</span>
            </div>
            <span v-if="!analysis.topTitles.length" class="text-muted">暂无职位</span>
          </div>
        </div>
      </div>

      <!-- 平台分布与代招委托客户画像 (Two Columns) -->
      <div class="two-charts-row" style="margin-top: 18px;">
        <!-- 全渠道平台分布与性质构成 -->
        <div class="info-card">
          <h4 class="chart-title">🌐 全渠道平台分布与性质构成</h4>
          <div class="platform-stat-list">
            <div v-for="p in analysis.platformDist" :key="p.platform" class="platform-stat-row">
              <div class="platform-stat-header">
                <span class="platform-stat-name">{{ p.platform }}</span>
                <span class="platform-stat-total">{{ p.total }} 个职位 ({{ p.ratio }}%)</span>
              </div>
              <el-progress 
                :percentage="p.ratio" 
                :status="p.headhunter > 0 ? 'warning' : 'success'" 
                :stroke-width="10" 
                :show-text="false"
              />
              <div class="platform-stat-sub">
                <span v-if="p.headhunter > 0" class="sub-hh">🤝 代招/猎头 {{ p.headhunter }} 岗</span>
                <span v-if="p.direct > 0" class="sub-direct">🏢 企业直招 {{ p.direct }} 岗</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 猎头代招主要委托客户 (如果为代招机构或有代招客户) -->
        <div class="info-card" v-if="analysis.clientDist && analysis.clientDist.length > 0">
          <h4 class="chart-title">🎯 猎头代招主要委托客户榜 (Top 10)</h4>
          <div class="roles-list">
            <div v-for="(c, idx) in analysis.clientDist" :key="idx" class="role-item">
              <span class="role-rank" :class="{ 'top-3': idx < 3 }">{{ idx + 1 }}</span>
              <span class="role-name" :title="c.name">{{ c.name }}</span>
              <span class="role-count" style="color: #c2185b; font-weight: 600;">{{ c.count }} 个在招</span>
            </div>
          </div>
        </div>
        <div class="info-card" v-else>
          <h4 class="chart-title">🏙️ 业务开展城市分布 (Top 10)</h4>
          <div class="roles-list">
            <div v-for="(c, idx) in analysis.cityDist.slice(0, 10)" :key="idx" class="role-item">
              <span class="role-rank" :class="{ 'top-3': idx < 3 }">{{ idx + 1 }}</span>
              <span class="role-name">{{ c.name }}</span>
              <span class="role-count">{{ c.value }} 个在招</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 猎头代理画像：主要客户行业与人员规模分布 (仅猎头代招机构展示) -->
      <div class="two-charts-row" v-if="analysis.isAgency && ((analysis.clientIndustryDist && analysis.clientIndustryDist.length > 0) || (analysis.clientScaleDist && analysis.clientScaleDist.length > 0))" style="margin-top: 18px;">
        <!-- 客户所属行业分布 -->
        <div class="info-card" v-if="analysis.clientIndustryDist && analysis.clientIndustryDist.length > 0">
          <h4 class="chart-title">🏭 猎头代理主要客户行业画像</h4>
          <div class="roles-list">
            <div v-for="(ind, idx) in analysis.clientIndustryDist" :key="idx" class="role-item">
              <span class="role-rank" :class="{ 'top-3': idx < 3 }">{{ idx + 1 }}</span>
              <span class="role-name">{{ ind.name }}</span>
              <span class="role-count" style="color: #1976d2; font-weight: 600;">{{ ind.value }} 岗</span>
            </div>
          </div>
        </div>

        <!-- 客户人员规模画像 -->
        <div class="info-card" v-if="analysis.clientScaleDist && analysis.clientScaleDist.length > 0">
          <h4 class="chart-title">👥 猎头代理客户人员规模画像</h4>
          <div class="roles-list">
            <div v-for="(sc, idx) in analysis.clientScaleDist" :key="idx" class="role-item">
              <span class="role-rank" :class="{ 'top-3': idx < 3 }">{{ idx + 1 }}</span>
              <span class="role-name">{{ sc.name }}</span>
              <span class="role-count" style="color: #2e7d32; font-weight: 600;">{{ sc.value }} 岗</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 背调与面试准备 Tab -->
    <div v-else-if="analysis && activeModalTab === 'prep'" v-loading="noteLoading" class="prep-container">
      <!-- 1. 一键外部背调入口 -->
      <div class="prep-card">
        <div class="prep-card-header">
          <div>
            <h4 class="prep-card-title">🔍 一键外部背调入口</h4>
            <span class="prep-card-sub">快速核查工商参保、劳动仲裁、加班风评与在职评价（目标：{{ prepTargetName }}）</span>
          </div>
        </div>
        <div class="external-links-row">
          <a :href="`https://aiqicha.baidu.com/s?q=${encodeURIComponent(prepTargetName)}`" target="_blank" rel="noopener noreferrer" class="ext-link-btn">
            🏢 爱企查（工商/参保）
          </a>
          <a :href="`https://www.qcc.com/web/search?key=${encodeURIComponent(prepTargetName)}`" target="_blank" rel="noopener noreferrer" class="ext-link-btn">
            ⚖️ 企查查（诉讼/仲裁）
          </a>
          <a :href="`https://maimai.cn/web/search_center?type=feed&query=${encodeURIComponent(prepTargetName)}`" target="_blank" rel="noopener noreferrer" class="ext-link-btn">
            💬 脉脉（风评/加班）
          </a>
          <a :href="`https://www.zhihu.com/search?type=content&q=${encodeURIComponent(prepTargetName + ' 怎么样')}`" target="_blank" rel="noopener noreferrer" class="ext-link-btn">
            📖 知乎（评价/体验）
          </a>
        </div>
      </div>

      <!-- 2. AI 公司全景调研简报 -->
      <div class="prep-card">
        <div class="prep-card-header">
          <div>
            <h4 class="prep-card-title">🤖 AI 公司全景调研简报</h4>
            <span class="prep-card-sub">基于企业信息与该公司 {{ company?.jobs?.length || 0 }} 个岗位 JD，自动推演团队用人意图、调研重点与定制反问</span>
          </div>
          <el-button type="primary" size="small" :loading="generatingBrief" @click="generateAiBrief">
            {{ companyNote.aiBrief ? '🔄 重新生成简报' : '✨ 一键生成 AI 调研简报' }}
          </el-button>
        </div>
        <div v-if="companyNote.aiBrief" class="ai-brief-box">{{ companyNote.aiBrief }}</div>
        <el-empty v-else description="点击右上角按钮，让 AI 汇总该企业多个岗位自动生成调研简报与反问清单" :image-size="60" />
      </div>

      <!-- 3. 投前避坑 & Offer 核实清单 -->
      <div class="prep-card">
        <div class="prep-card-header">
          <div>
            <h4 class="prep-card-title">✅ 投前避坑 & Offer 核实清单</h4>
            <span class="prep-card-sub">勾选后自动保存，避免遗漏关键风险项（已完成 {{ checkedChecklistCount }} / {{ checklistItems.length }} 项）</span>
          </div>
        </div>
        <div class="checklist-grid">
          <label
            v-for="item in checklistItems"
            :key="item.key"
            class="checklist-item"
            :class="{ 'is-checked': !!companyNote.riskChecklist[item.key] }"
          >
            <el-checkbox
              :model-value="!!companyNote.riskChecklist[item.key]"
              @change="(val) => toggleChecklistItem(item.key, val)"
            >
              <span class="checklist-title">{{ item.label }}</span>
            </el-checkbox>
            <div class="checklist-desc">{{ item.desc }}</div>
          </label>
        </div>
      </div>

      <!-- 4. 调研与面试笔记 -->
      <div class="prep-card">
        <div class="prep-card-header">
          <div>
            <h4 class="prep-card-title">📓 我的调研与面试笔记</h4>
            <span class="prep-card-sub">按公司持久化沉淀，下次面试或复盘随时查看</span>
          </div>
          <el-button type="success" size="small" :loading="savingNote" @click="saveCompanyNote">
            💾 保存笔记
          </el-button>
        </div>
        <div class="notes-form-grid">
          <div class="note-field">
            <label class="note-label">核心业务、产品体验与竞品笔记</label>
            <el-input
              v-model="companyNote.businessModel"
              type="textarea"
              :rows="3"
              placeholder="记录它的盈利模式、核心产品体验、主要竞争对手与行业地位..."
            />
          </div>
          <div class="note-field">
            <label class="note-label">面试前调研重点 & 定制反问清单</label>
            <el-input
              v-model="companyNote.interviewPrep"
              type="textarea"
              :rows="3"
              placeholder="记录准备向面试官/HR 反问的问题（如 HC 来源、前3个月目标、考核指标等）..."
            />
          </div>
          <div class="note-field">
            <label class="note-label">Offer 核实记录（签约主体 / 薪资结构 / 汇报线）</label>
            <el-input
              v-model="companyNote.offerNotes"
              type="textarea"
              :rows="2"
              placeholder="记录签约主体、Base 与绩效比例、年终奖规则、公积金比例、直属上级等..."
            />
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="visible = false">关闭</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { analyzeCompany } from '~/utils/companyAnalytics'

// Echarts setup
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, PieChart, LineChart } from 'echarts/charts'
import {
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent
} from 'echarts/components'
import VChart from 'vue-echarts'

use([
  CanvasRenderer,
  BarChart,
  PieChart,
  LineChart,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent
])

const emit = defineEmits(['updated'])

const visible = ref(false)
const company = ref(null)
const selectedPlatform = ref('all')
const descExpanded = ref(false)
const activeModalTab = ref('analytics')
const showPlatformCompare = ref(true)
const editingProfile = ref(false)
const savingProfile = ref(false)
const profileForm = ref({
  companyFullName: '',
  brandName: '',
  creditCode: '',
  entityType: 'employer',
  industry: '',
  scale: '',
  stage: '',
  companyType: '',
  isLocked: false,
  lockedFields: []
})

const toggleProfileEdit = () => {
  if (!editingProfile.value && company.value) {
    profileForm.value = {
      companyFullName: basicInfo.value?.companyFullName || company.value.companyFullName || company.value.companyName || '',
      brandName: company.value.brandName || '',
      creditCode: basicInfo.value?.creditCode || company.value.creditCode || '',
      entityType: company.value.entityType || (company.value.isAgency ? 'agency' : 'employer'),
      industry: basicInfo.value?.industry || company.value.industry || '',
      scale: basicInfo.value?.scale || company.value.scale || '',
      stage: basicInfo.value?.stage || company.value.stage || '',
      companyType: basicInfo.value?.companyType || company.value.companyType || '',
      isLocked: Boolean(company.value.isLocked),
      lockedFields: Array.isArray(company.value.lockedFields) ? [...company.value.lockedFields] : []
    }
  }
  editingProfile.value = !editingProfile.value
}

const saveProfile = async () => {
  if (!company.value?.canonicalId) return
  savingProfile.value = true
  try {
    const res = await $fetch('/api/companies/profile', {
      method: 'PUT',
      body: {
        canonicalId: company.value.canonicalId,
        companyFullName: profileForm.value.companyFullName,
        brandName: profileForm.value.brandName,
        creditCode: profileForm.value.creditCode,
        entityType: profileForm.value.entityType,
        industry: profileForm.value.industry,
        scale: profileForm.value.scale,
        stage: profileForm.value.stage,
        companyType: profileForm.value.companyType,
        isLocked: profileForm.value.isLocked,
        lockedFields: profileForm.value.lockedFields,
        autoLockEdited: false
      }
    })
    if (res?.success && res.data) {
      const updated = res.data
      company.value = {
        ...company.value,
        companyName: updated.canonicalName || company.value.companyName,
        companyFullName: updated.companyFullName || updated.canonicalName,
        brandName: updated.brandName || '',
        creditCode: updated.creditCode || null,
        entityType: updated.entityType || 'employer',
        isAgency: updated.entityType === 'agency',
        isVerified: Boolean(updated.isVerified),
        isLocked: Boolean(updated.isLocked),
        lockedFields: updated.lockedFields ? (() => { try { return JSON.parse(updated.lockedFields) } catch { return [] } })() : [],
        industry: updated.industry || null,
        scale: updated.scale || null,
        stage: updated.stage || null,
        companyType: updated.companyType || null
      }
      editingProfile.value = false
      ElMessage.success(res.message || '企业档案已更新并锁定')
      emit('updated')
    } else {
      ElMessage.error(res?.error || '保存失败')
    }
  } catch (e) {
    console.error('Failed to save profile:', e)
    ElMessage.error('保存企业档案失败')
  } finally {
    savingProfile.value = false
  }
}

// 背调与面试准备状态
const noteLoading = ref(false)
const savingNote = ref(false)
const generatingBrief = ref(false)
const companyNote = ref({
  businessModel: '',
  riskChecklist: {},
  interviewPrep: '',
  offerNotes: '',
  aiBrief: ''
})

const checklistItems = [
  { key: 'insuredChecked', label: '工商参保人数与实缴核查', desc: '确认参保人数与招聘声称规模匹配，排除空壳/皮包公司' },
  { key: 'arbitrationChecked', label: '劳动仲裁与司法诉讼排查', desc: '查看近期是否有大量欠薪、违法辞退或限高记录' },
  { key: 'overtimeChecked', label: '作息与加班风评核查', desc: '通过脉脉/小红书确认是否大小周、隐形加班与裁员口碑' },
  { key: 'housingFundChecked', label: '公积金基数与缴纳比例', desc: '确认是否全额缴纳五险一金及实际缴纳比例' },
  { key: 'contractSubjectChecked', label: '劳动合同签约主体核实', desc: '确认签约甲方为核心主体而非第三方外包/劳务派遣' },
  { key: 'salaryStructureChecked', label: 'Base/绩效/年终奖结构', desc: '问清固定薪资占比、绩效扣发规则与试用期是否打折' }
]

const checkedChecklistCount = computed(() => {
  return checklistItems.filter(item => !!companyNote.value.riskChecklist?.[item.key]).length
})

const prepTargetName = computed(() => {
  return basicInfo.value?.companyFullName || company.value?.companyFullName || company.value?.companyName || ''
})

const loadCompanyNote = async (companyName, canonicalId = '') => {
  if (!companyName && !canonicalId) return
  noteLoading.value = true
  try {
    const res = await $fetch('/api/companies/note', {
      params: { companyName, canonicalId: canonicalId || undefined }
    })
    if (res?.success && res.data) {
      companyNote.value = {
        businessModel: res.data.businessModel || '',
        riskChecklist: res.data.riskChecklist || {},
        interviewPrep: res.data.interviewPrep || '',
        offerNotes: res.data.offerNotes || '',
        aiBrief: res.data.aiBrief || ''
      }
    }
  } catch (e) {
    console.error('Failed to load company note:', e)
  } finally {
    noteLoading.value = false
  }
}

const saveCompanyNote = async (silent = false) => {
  const companyName = company.value?.companyName
  const canonicalId = company.value?.canonicalId || ''
  if (!companyName && !canonicalId) return
  savingNote.value = true
  try {
    const res = await $fetch('/api/companies/note', {
      method: 'PUT',
      body: {
        companyName,
        canonicalId: canonicalId || undefined,
        ...companyNote.value
      }
    })
    if (res?.success) {
      if (!silent) ElMessage.success('背调与面试笔记已保存')
    } else if (!silent) {
      ElMessage.error(res?.error || '保存失败')
    }
  } catch (e) {
    console.error('Failed to save company note:', e)
    if (!silent) ElMessage.error('保存失败')
  } finally {
    savingNote.value = false
  }
}

const toggleChecklistItem = (key, val) => {
  companyNote.value.riskChecklist = {
    ...companyNote.value.riskChecklist,
    [key]: !!val
  }
  saveCompanyNote(true)
}

const generateAiBrief = async () => {
  const companyName = company.value?.companyName
  const canonicalId = company.value?.canonicalId || ''
  if (!companyName) return
  generatingBrief.value = true
  try {
    const res = await $fetch('/api/companies/ai-brief', {
      method: 'POST',
      body: {
        companyName,
        canonicalId: canonicalId || undefined,
        companyInfo: {
          companyFullName: prepTargetName.value,
          industry: basicInfo.value?.industry,
          scale: basicInfo.value?.scale,
          stage: basicInfo.value?.stage,
          companyType: basicInfo.value?.companyType,
          isAgency: company.value?.isAgency
        },
        totalJobsCount: company.value?.jobs?.length || 0,
        jobs: (company.value?.jobs || []).slice(0, 15)
      }
    })
    if (res?.success && res.data?.aiBrief) {
      companyNote.value.aiBrief = res.data.aiBrief
      ElMessage.success('AI 公司全景调研简报已生成并保存')
    } else {
      ElMessage.error(res?.error || '生成失败')
    }
  } catch (e) {
    console.error('Failed to generate AI brief:', e)
    ElMessage.error('生成 AI 简报失败')
  } finally {
    generatingBrief.value = false
  }
}

const open = (companyData) => {
  company.value = companyData
  selectedPlatform.value = 'all'
  descExpanded.value = false
  editingProfile.value = false
  showPlatformCompare.value = (companyData?.platformProfiles?.length || 0) > 1
  activeModalTab.value = 'analytics'
  companyNote.value = {
    businessModel: '',
    riskChecklist: {},
    interviewPrep: '',
    offerNotes: '',
    aiBrief: ''
  }
  visible.value = true
  if (companyData?.companyName || companyData?.canonicalId) {
    loadCompanyNote(companyData.companyName, companyData.canonicalId || '')
  }
}

defineExpose({ open })

const toggleDesc = () => {
  descExpanded.value = !descExpanded.value
}

const copyCreditCode = (code) => {
  if (!code) return
  if (navigator?.clipboard?.writeText) {
    navigator.clipboard.writeText(code)
      .then(() => ElMessage.success('统一社会信用代码已复制'))
      .catch(() => fallbackCopy(code))
  } else {
    fallbackCopy(code)
  }
}

const fallbackCopy = (text) => {
  try {
    const input = document.createElement('input')
    input.value = text
    document.body.appendChild(input)
    input.select()
    document.execCommand('copy')
    document.body.removeChild(input)
    ElMessage.success('统一社会信用代码已复制')
  } catch (e) {
    ElMessage.error('复制失败，请手动选择复制')
  }
}

const analysis = computed(() => {
  if (!company.value) return null
  return analyzeCompany(company.value, selectedPlatform.value)
})

const basicInfo = computed(() => {
  const c = company.value || {}
  const raw = c.rawData || {}
  const raw2 = c.rawData2 || {}
  const raw3 = c.rawData3 || {}

  const companyFullName = c.companyFullName || raw2.companyFullName || raw2.compFullName || raw3.companyFullName || raw3['公司全称'] || raw3.compFullName || raw.companyFullName || raw.compFullName || ''
  const industry = c.industry || raw2.industry || raw2.companyIndustry || raw2.compIndustry || raw3.industry || raw3['公司行业'] || raw3.companyIndustry || raw3.compIndustry || raw.industry || raw.companyIndustry || raw.compIndustry || ''
  const scale = c.scale || raw2.scale || raw2.companyScale || raw2.compScale || raw3.scale || raw3['公司规模'] || raw3.companyScale || raw3.compScale || raw.scale || raw.companyScale || raw.compScale || ''
  const stage = c.stage || raw2.stage || raw2.companyStage || raw2.compStage || raw3.stage || raw3['融资阶段'] || raw3.companyStage || raw3.compStage || raw.stage || raw.companyStage || raw.compStage || ''
  const companyType = c.companyType || raw2.companyType || raw2.compKindName || raw3.companyType || raw3['企业类型'] || raw3.compKindName || raw.companyType || raw.compKindName || ''
  const creditCode = c.creditCode || raw2.creditCode || raw2.unifiedSocialCreditCode || raw3.creditCode || raw3.unifiedSocialCreditCode || raw3['统一社会信用代码'] || raw.creditCode || raw.unifiedSocialCreditCode || ''

  const address = raw2.companyAddress || raw2.address || raw2.businessAddress || raw3['详细完整地址'] || raw3.companyAddress || raw3.address || raw.companyAddress || raw.address || raw.businessAddress || ''
  const legalPerson = raw2.legalPerson || raw2.representative || raw2.businessLicense?.legalPerson || raw3['法定代表人'] || raw3.legalPerson || raw3.representative || raw.legalPerson || raw.representative || raw.businessLicense?.legalPerson || ''
  const registeredCapital = raw2.registeredCapital || raw2.businessLicense?.registeredCapital || raw3['注册资金'] || raw3['注册资本'] || raw3.registeredCapital || raw.registeredCapital || raw.businessLicense?.registeredCapital || ''
  const establishmentDate = raw2.establishmentDate || raw2.businessLicense?.startDate || raw3['成立日期'] || raw3.establishmentDate || raw.establishmentDate || raw.businessLicense?.startDate || ''

  const description = raw2.companyDesc || raw2.intro || raw2.description || raw2.companyIntro || raw3.companyDesc || raw3.intro || raw.companyDesc || raw.intro || raw.description || raw.companyIntro || ''

  let welfare = []
  if (Array.isArray(c.welfareList) && c.welfareList.length > 0) {
    welfare = c.welfareList
  } else if (Array.isArray(raw2.welfareList) && raw2.welfareList.length > 0) {
    welfare = raw2.welfareList
  } else if (Array.isArray(raw3.welfareList) && raw3.welfareList.length > 0) {
    welfare = raw3.welfareList
  } else if (typeof raw3['公司福利'] === 'string' && raw3['公司福利'].trim()) {
    welfare = raw3['公司福利'].split(',').map(s => s.trim()).filter(Boolean)
  } else if (Array.isArray(raw.welfare) && raw.welfare.length > 0) {
    welfare = raw.welfare
  } else if (Array.isArray(raw.welfareList) && raw.welfareList.length > 0) {
    welfare = raw.welfareList
  }

  const hasAnyBasicInfo = !!(
    creditCode ||
    companyFullName ||
    industry ||
    scale ||
    stage ||
    companyType ||
    address ||
    legalPerson ||
    registeredCapital ||
    establishmentDate ||
    description ||
    welfare.length
  )

  return {
    hasAnyBasicInfo,
    companyFullName,
    industry,
    scale,
    stage,
    companyType,
    creditCode,
    address,
    legalPerson,
    registeredCapital,
    establishmentDate,
    description,
    welfare
  }
})

const heatLevel = computed(() => {
  const score = analysis.value?.summary.heatScore || 0
  if (score >= 60) {
    return { text: '旺盛扩招', color: '#ea580c', tip: '近期有大量新发职位，业务处于扩张期' }
  } else if (score >= 30) {
    return { text: '平稳招聘', color: '#16a34a', tip: '常规岗位轮换与补招，招聘节奏稳定' }
  } else {
    return { text: '招聘收紧', color: '#64748b', tip: '近期新发岗位少，存量职位占主导' }
  }
})

// 1. 月度招聘趋势折线图
const monthlyTrendOption = computed(() => {
  const data = analysis.value?.monthlyTrend || []
  const xData = data.map(d => d.month)
  const yData = data.map(d => d.count)

  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
    grid: { left: '3%', right: '4%', bottom: '5%', top: '15%', containLabel: true },
    xAxis: {
      type: 'category',
      data: xData,
      boundaryGap: false,
      axisLabel: { color: '#64748b' }
    },
    yAxis: {
      type: 'value',
      name: '新发职位数',
      splitLine: { lineStyle: { stroke: '#f1f5f9', type: 'dashed' } }
    },
    series: [
      {
        name: '新发职位',
        type: 'line',
        smooth: true,
        data: yData,
        symbolSize: 8,
        itemStyle: { color: '#0ea5e9' },
        lineStyle: { width: 3, color: '#0ea5e9' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(14, 165, 233, 0.4)' },
              { offset: 1, color: 'rgba(14, 165, 233, 0.02)' }
            ]
          }
        }
      }
    ]
  }
})

// 2. 薪资分布直方图
const salaryDistOption = computed(() => {
  const data = analysis.value?.salaryDist || []
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: '3%', right: '4%', bottom: '5%', top: '10%', containLabel: true },
    xAxis: {
      type: 'category',
      data: data.map(d => d.range),
      axisLabel: { interval: 0 }
    },
    yAxis: { type: 'value', splitLine: { lineStyle: { stroke: '#f1f5f9', type: 'dashed' } } },
    series: [
      {
        name: '岗位数量',
        type: 'bar',
        barWidth: '50%',
        data: data.map(d => d.count),
        itemStyle: { color: '#3b82f6', borderRadius: [4, 4, 0, 0] }
      }
    ]
  }
})

// 3. 经验要求分布饼图
const expDistOption = computed(() => {
  const data = analysis.value?.expDist || []
  return {
    tooltip: { trigger: 'item' },
    legend: { bottom: '0', left: 'center' },
    series: [
      {
        name: '经验年限',
        type: 'pie',
        radius: ['35%', '65%'],
        center: ['50%', '42%'],
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
        data: data
      }
    ],
    color: ['#0284c7', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#94a3b8']
  }
})
</script>

<style scoped>
:deep(.el-dialog__body) {
  max-height: 80vh;
  overflow-y: auto;
  padding: 16px 20px 24px 20px;
}

.analytics-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.company-header-hero {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #f8fafc;
  padding: 16px 20px;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
}

.hero-left {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.company-title-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.company-main-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #0f172a;
}

.company-full-name-sub {
  font-size: 13px;
  color: #64748b;
  font-weight: 500;
}

.company-meta-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.heat-score-badge-card {
  border: 2px solid;
  border-radius: 10px;
  padding: 10px 18px;
  text-align: right;
  background: white;
  min-width: 170px;
}

.heat-score-val {
  font-size: 28px;
  font-weight: 800;
  line-height: 1;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.heat-unit {
  font-size: 14px;
  font-weight: 500;
  margin-left: 2px;
}

.heat-score-label {
  font-size: 13px;
  font-weight: 700;
  color: #334155;
  margin-top: 4px;
}

.heat-score-desc {
  font-size: 11px;
  color: #64748b;
  margin-top: 2px;
}

/* 企业基础档案卡片 */
.basic-profile-card {
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 16px 20px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
}

.profile-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  border-bottom: 1px solid #f1f5f9;
  padding-bottom: 10px;
}

.profile-title-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.profile-section-title {
  font-size: 15px;
  font-weight: 700;
  color: #1e293b;
  margin: 0;
}

.profile-sub-title {
  font-size: 12px;
  color: #94a3b8;
}

.profile-info-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 10px 16px;
}

.profile-info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: #f8fafc;
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid #f1f5f9;
}

.profile-info-item.full-width {
  grid-column: 1 / -1;
}

.item-label {
  font-size: 11px;
  color: #64748b;
  font-weight: 500;
}

.item-value {
  font-size: 13px;
  color: #1e293b;
  font-weight: 600;
  word-break: break-all;
}

.item-value-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.code-font {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-weight: 700;
  font-size: 13px;
  color: #0f172a;
  letter-spacing: 0.5px;
}

.copy-code-btn {
  padding: 0 4px;
  height: 20px;
  font-size: 11px;
}

.profile-welfare-block {
  background: #f0fdf4;
  border: 1px solid #dcfce7;
  border-radius: 8px;
  padding: 12px 14px;
  margin-top: 12px;
}

.welfare-label {
  font-size: 12px;
  font-weight: 700;
  color: #166534;
  margin-bottom: 8px;
}

.welfare-tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.welfare-pill {
  border-radius: 4px;
}

.profile-desc-block {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 12px 14px;
  margin-top: 12px;
}

.desc-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.desc-label {
  font-size: 12px;
  font-weight: 700;
  color: #334155;
}

.desc-content {
  font-size: 13px;
  color: #475569;
  line-height: 1.6;
  white-space: pre-wrap;
}

.desc-content.is-collapsed {
  max-height: 80px;
  overflow: hidden;
  position: relative;
  mask-image: linear-gradient(180deg, #000 60%, transparent);
}

/* 分界标题 */
.section-divider-bar {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 4px;
  padding: 4px 2px;
}

.divider-title {
  font-size: 15px;
  font-weight: 700;
  color: #1e293b;
}

.divider-sub {
  font-size: 12px;
  color: #94a3b8;
}

/* KPI Matrix */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

.kpi-card {
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-title {
  font-size: 12px;
  color: #64748b;
  font-weight: 500;
}

.kpi-num {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;
}

.kpi-num.primary { color: #0284c7; }
.kpi-num.warning { color: #ea580c; }
.kpi-num.success { color: #16a34a; }
.kpi-num.accent { color: #d97706; }

.kpi-sub {
  font-size: 11px;
  color: #94a3b8;
}

.chart-card, .info-card {
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 16px;
}

.chart-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
}

.chart-title {
  margin: 0 0 10px 0;
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
}

.chart-sub {
  font-size: 12px;
  color: #94a3b8;
}

.chart {
  height: 260px;
  width: 100%;
}

.trend-line-chart {
  height: 250px;
}

.two-charts-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

/* Skills & Roles */
.skills-cloud-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tech-tag {
  font-size: 12px;
  padding: 4px 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tag-badge {
  background: rgba(0, 0, 0, 0.08);
  border-radius: 10px;
  padding: 0 5px;
  font-size: 10px;
}

.roles-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.role-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 4px;
  background: #f8fafc;
  font-size: 13px;
}

.role-rank {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #e2e8f0;
  color: #64748b;
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.role-rank.top-3 {
  background: #0ea5e9;
  color: white;
}

.role-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #334155;
}

.role-count {
  font-weight: 600;
  color: #0284c7;
  font-size: 12px;
}

.text-muted {
  color: #94a3b8;
  font-size: 12px;
}

.platform-filter-wrapper {
  display: flex;
  align-items: center;
}

.platform-stat-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.platform-stat-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.platform-stat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
}

.platform-stat-name {
  font-weight: 600;
  color: #1e293b;
}

.platform-stat-total {
  font-size: 12px;
  color: #64748b;
}

.platform-stat-sub {
  display: flex;
  gap: 12px;
  font-size: 11px;
  margin-top: 2px;
}

.sub-hh {
  color: #c2185b;
  font-weight: 500;
}

.sub-direct {
  color: #059669;
  font-weight: 500;
}

.modal-mode-tabs {
  margin-bottom: 16px;
  display: flex;
  justify-content: flex-start;
}

.prep-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.prep-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 16px 20px;
}

.prep-card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.prep-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #0f172a;
}

.prep-card-sub {
  font-size: 12.5px;
  color: #64748b;
  display: block;
  margin-top: 2px;
}

.external-links-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.ext-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  color: #1e293b;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  transition: all 0.2s ease;
}

.ext-link-btn:hover {
  background: #eff6ff;
  border-color: #3b82f6;
  color: #1d4ed8;
}

.ai-brief-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px 16px;
  font-size: 13.5px;
  line-height: 1.7;
  color: #1e293b;
  white-space: pre-wrap;
}

.checklist-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.checklist-item {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px 12px;
  background: #f8fafc;
  cursor: pointer;
  transition: all 0.2s ease;
}

.checklist-item.is-checked {
  background: #f0fdf4;
  border-color: #86efac;
}

.checklist-title {
  font-weight: 600;
  font-size: 13.5px;
  color: #0f172a;
}

.checklist-desc {
  font-size: 12px;
  color: #64748b;
  margin-left: 24px;
  margin-top: 2px;
}

.notes-form-grid {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.note-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.note-label {
  font-size: 13px;
  font-weight: 600;
  color: #334155;
}

.profile-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.profile-edit-panel {
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 14px 16px 10px;
  margin-bottom: 14px;
}

.profile-aliases-block {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed #e2e8f0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  font-size: 12px;
}

.aliases-label {
  color: #64748b;
  font-weight: 600;
  margin-right: 8px;
}

.multi-platform-compare-block {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid #e2e8f0;
}

.multi-platform-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.multi-platform-title {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
}

@media (max-width: 900px) {
  .company-header-hero {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
  .kpi-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .two-charts-row,
  .checklist-grid {
    grid-template-columns: 1fr;
  }
}
</style>
