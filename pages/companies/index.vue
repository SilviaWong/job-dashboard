<template>
  <div class="companies-page">
    <el-card shadow="never">
      <template #header>
        <div class="card-header-col">
          <!-- 第一行：极简 3 Tab 分层 + 搜索 + 排序 + 更多筛选 -->
          <div class="card-header">
            <div class="view-tabs">
              <button
                v-for="tab in viewTabs"
                :key="tab.key"
                type="button"
                class="view-tab-btn"
                :class="{ 'is-active': activeViewTab === tab.key }"
                :title="tab.desc"
                @click="switchViewTab(tab.key)"
              >
                <span>{{ tab.label }}</span>
                <span v-if="tabCounts[tab.key] !== undefined" class="tab-count">
                  {{ tabCounts[tab.key] }}
                </span>
              </button>
            </div>

            <div class="header-right-tools">
              <el-input
                v-model="searchQuery"
                placeholder="搜索公司名称、城市或职位..."
                style="width: 220px"
                clearable
                @clear="handleFilterChange"
              >
                <template #prefix>
                  <span>🔍</span>
                </template>
              </el-input>

              <el-select v-model="sortBy" style="width: 150px;" @change="handleFilterChange">
                <el-option label="🤖 最高 AI 匹配分" value="maxAiScore" />
                <el-option label="🔥 近期活跃岗数" value="activeJobs" />
                <el-option label="💰 平均薪资" value="avgSalary" />
                <el-option label="🕒 最近活跃" value="latestUpdate" />
                <el-option label="📊 总职位数" value="totalJobs" />
              </el-select>

              <el-badge :value="activeMoreFilterCount" :hidden="activeMoreFilterCount === 0" type="primary">
                <el-button
                  :type="showMoreFilters ? 'primary' : 'default'"
                  plain
                  @click="showMoreFilters = !showMoreFilters"
                >
                  <el-icon><SlidersHorizontal /></el-icon>&nbsp;更多筛选
                </el-button>
              </el-badge>

              <el-button type="primary" @click="handleFilterChange" :loading="loading">
                刷新
              </el-button>
            </div>
          </div>

          <!-- 可折叠更多筛选面板 -->
          <div v-show="showMoreFilters" class="more-filters-panel">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 13px; color: #606266;">类型:</span>
              <el-radio-group v-model="agencyFilter" size="small" @change="handleFilterChange">
                <el-radio-button value="direct">用人企业</el-radio-button>
                <el-radio-button value="employer">纯直招</el-radio-button>
                <el-radio-button value="mixed">混合型</el-radio-button>
                <el-radio-button value="agency">猎头/代招</el-radio-button>
                <el-radio-button value="all">全部</el-radio-button>
              </el-radio-group>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 13px; color: #606266;">平台:</span>
              <el-select v-model="platformFilter" size="small" style="width: 105px;" @change="handleFilterChange">
                <el-option label="全部" value="all" />
                <el-option label="Boss直聘" value="Boss直聘" />
                <el-option label="前程无忧" value="51job" />
                <el-option label="猎聘" value="猎聘" />
                <el-option label="智联招聘" value="智联" />
              </el-select>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 13px; color: #606266;">城市:</span>
              <el-select v-model="cityFilter" size="small" style="width: 110px;" @change="handleFilterChange">
                <el-option label="全部城市" value="all" />
                <el-option label="上海" value="上海" />
                <el-option label="杭州" value="杭州" />
                <el-option label="深圳" value="深圳" />
                <el-option label="苏州" value="苏州" />
                <el-option label="北京" value="北京" />
                <el-option label="广州" value="广州" />
                <el-option label="南京" value="南京" />
                <el-option label="合肥" value="合肥" />
              </el-select>
            </div>
            <el-checkbox v-model="showBlacklisted" @change="handleFilterChange">
              显示黑名单企业
            </el-checkbox>
            <el-button size="small" text type="info" @click="resetMoreFilters">重置筛选</el-button>
          </div>
        </div>
      </template>

      <div v-loading="loading">
        <!-- 存量数据一键归并提示条 -->
        <el-alert
          v-if="unlinkedCount > 0"
          type="info"
          show-icon
          :closable="false"
          style="margin-bottom: 14px;"
        >
          <template #title>
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
              <span>检测到 <strong>{{ unlinkedCount }}</strong> 条历史企业/职位记录尚未完成跨平台统一归并（信用代码/别名对齐与猎头甲方关联）。</span>
              <el-button type="primary" size="small" :loading="backfilling" @click="runBackfill">
                ✨ 一键归并历史数据
              </el-button>
            </div>
          </template>
        </el-alert>

        <div style="margin-bottom: 15px; color: #606266; font-size: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
            <span>{{ currentViewTabInfo.desc }} · 共 <strong>{{ totalCompanies }}</strong> 家企业</span>
            <el-badge :value="comparedCompanies.length" :hidden="comparedCompanies.length === 0" type="danger">
              <el-button
                type="warning"
                size="small"
                :disabled="comparedCompanies.length < 2"
                @click="openCompareModal"
              >
                ⚖️ 横向对比 ({{ comparedCompanies.length }}/4)
              </el-button>
            </el-badge>
            <el-button v-if="comparedCompanies.length > 0" size="small" text type="info" @click="clearCompared">
              清空对比
            </el-button>
          </div>
          <span style="font-size: 12px; color: #94a3b8;">提示：勾选企业左侧复选框可选择 2~4 家企业进行横向对比</span>
        </div>
        
        <el-collapse v-if="companies.length > 0">
          <el-collapse-item 
            v-for="company in companies" 
            :key="company.canonicalId || company.companyName"
            :name="company.canonicalId || company.companyName"
          >
            <template #title>
              <div class="company-title-wrapper">
                <div class="company-title">
                  <!-- 对比复选框 -->
                  <el-checkbox
                    :model-value="isCompanyCompared(company)"
                    @change="(val) => toggleCompareCompany(company, val)"
                    @click.stop
                    style="margin-right: 10px;"
                    title="勾选加入企业横向对比 (最多4家)"
                  />
                  <span class="company-name" :class="{'is-agency-name': company.isAgency}">
                    {{ company.companyFullName || company.companyName }}
                    <span 
                      v-if="!company.isAgency && company.brandName && company.companyFullName && company.brandName !== company.companyFullName" 
                      class="company-brand-sub"
                    >
                      ({{ company.brandName }})
                    </span>
                  </span>
                  <el-tag size="small" v-if="company.entityType === 'agency' || company.isAgency" type="danger" effect="plain" style="margin-left: 6px;">
                    🤝 猎头/代招
                  </el-tag>
                  <el-tag size="small" v-else-if="company.entityType === 'mixed'" type="warning" effect="plain" style="margin-left: 6px;">
                    🔀 混合(直招+代招)
                  </el-tag>
                  <el-tag size="small" v-if="company.isVerified && company.creditCode" type="success" effect="plain" style="margin-left: 4px;" :title="'统一社会信用代码：' + company.creditCode">
                    ✓ 工商认证
                  </el-tag>
                  <el-tag size="small" v-if="company.isLocked || (company.lockedFields && company.lockedFields.length > 0)" type="info" effect="plain" style="margin-left: 4px;" title="已人工锁定部分档案字段，同步时不被覆盖">
                    🔒 已锁定
                  </el-tag>
                  <el-select
                    :model-value="company.entityType || (company.isAgency ? 'agency' : 'employer')"
                    size="small"
                    style="width: 96px; margin-left: 8px; margin-right: 6px;"
                    @change="(val) => changeEntityType(company, val)"
                    @click.stop
                  >
                    <el-option label="直招" value="employer" />
                    <el-option label="混合" value="mixed" />
                    <el-option label="猎头" value="agency" />
                  </el-select>
                  <!-- 职位所在城市标签 -->
                  <el-tag 
                    v-if="company.cities && company.cities.length > 0" 
                    size="small" 
                    type="primary" 
                    effect="light"
                    style="margin-right: 6px;"
                  >
                    📍 {{ company.cities.slice(0, 3).join(' · ') }}<span v-if="company.cities.length > 3"> 等{{ company.cities.length }}城</span>
                  </el-tag>
                  <el-tag size="small" type="info" v-if="company.isAgency || company.industry || company.rawData?.industry">
                    {{ company.isAgency ? '人力资源服务' : (company.industry || company.rawData?.industry) }}
                  </el-tag>
                  <el-tag size="small" type="success" v-if="!company.isAgency && (company.scale || company.rawData?.scale)">
                    {{ company.scale || company.rawData?.scale }}
                  </el-tag>
                  <el-tag size="small" :type="company.activeJobsCount > 0 ? 'success' : 'info'" effect="dark" style="margin-left: 4px;">
                    <span v-if="company.activeJobsCount > 0">🔥 {{ company.activeJobsCount }} 活跃 / </span>共 {{ company.jobs?.length || 0 }} 岗
                  </el-tag>
                  <el-tag v-if="!company.isAgency && company.headhunterChannelCount > 0" size="small" type="warning" effect="light" style="margin-left: 4px;" title="通过猎头渠道代招该企业的岗位数量">
                    🤝 +{{ company.headhunterChannelCount }} 猎头代招
                  </el-tag>
                  <el-tag v-if="company.favoritedCount > 0" size="small" type="warning" effect="light">
                    ⭐ {{ company.favoritedCount }} 已收藏
                  </el-tag>
                  <el-tag v-if="company.isBlacklisted" size="small" type="danger" effect="dark">
                    ⛔ 黑名单
                  </el-tag>
                </div>
                
                <div class="company-header-actions" @click.stop>
                  <div class="platform-tags">
                    <el-tag 
                      v-for="plat in company.platformSources" 
                      :key="plat" 
                      size="small"
                      :type="getPlatformType(plat)"
                      effect="dark"
                    >
                      {{ plat }} <span v-if="company.platformStats?.[plat]?.total">({{ company.platformStats[plat].total }}<span v-if="company.isAgency && company.platformStats[plat].headhunter">·代招</span>)</span>
                    </el-tag>
                  </div>
                  <el-button
                    v-if="company.canonicalId"
                    size="small"
                    type="info"
                    plain
                    round
                    style="margin-left: 8px;"
                    title="将该重复企业合并至另一家标准企业，并自动沉淀别名"
                    @click.stop="openMergeDialog(company)"
                  >
                    🔗 合并
                  </el-button>
                  <!-- 打开画像与趋势弹窗 -->
                  <el-button
                    size="small"
                    type="primary"
                    plain
                    round
                    style="margin-left: 6px;"
                    @click.stop="openAnalyticsModal(company)"
                  >
                    📈 招聘画像与趋势
                  </el-button>
                </div>
              </div>
            </template>
            
            <div class="company-content">
              <!-- 猎头代招委托方客户条 -->
              <div v-if="company.isAgency && company.clientCompanies && company.clientCompanies.length > 0" class="agency-clients-bar">
                <span class="agency-clients-label">🎯 委托方客户 (共 {{ company.clientCompanies.length }} 家)：</span>
                <span class="agency-clients-text">
                  {{ company.clientCompanies.slice(0, 6).join('、') }}<span v-if="company.clientCompanies.length > 6"> 等</span>
                </span>
              </div>
              <!-- 企业简明招聘雷达条 -->
              <div class="company-quick-radar">
                <div class="radar-item" v-if="company.cities && company.cities.length > 0">
                  <span class="radar-label">在招城市</span>
                  <span class="radar-val" :title="company.cities.join('、')">
                    {{ company.cities.slice(0, 2).join(' · ') }}<span v-if="company.cities.length > 2"> (+{{ company.cities.length - 2 }})</span>
                  </span>
                </div>
                <div class="radar-divider" v-if="company.cities && company.cities.length > 0"></div>
                <div class="radar-item">
                  <span class="radar-label">招聘热度</span>
                  <span class="radar-val" :style="{ color: getCompanyHeat(company).color }">
                    {{ getCompanyHeat(company).score }}分 · {{ getCompanyHeat(company).text }}
                  </span>
                </div>
                <div class="radar-divider"></div>
                <div class="radar-item">
                  <span class="radar-label">近30天新发</span>
                  <span class="radar-val">{{ getCompanyRecent30d(company) }} 岗</span>
                </div>
                <div class="radar-divider"></div>
                <div class="radar-item">
                  <span class="radar-label">预估薪资</span>
                  <span class="radar-val">{{ getCompanySalary(company) }}</span>
                </div>
                <el-button 
                  size="small" 
                  type="primary" 
                  link 
                  style="margin-left: auto;" 
                  @click.stop="openAnalyticsModal(company)"
                >
                  查看多平台对比与技能画像 →
                </el-button>
              </div>


              <!-- 职位网格 (Job Grid) -->
              <div class="job-card-grid" v-if="company.jobs && company.jobs.length > 0">
                <div class="job-card" :class="{ 'is-expired': job.status === 'expired' || job.status === 'closed', 'is-hidden': job.isHidden }" v-for="job in company.jobs" :key="job.jobId" @click="viewDetails(job)">
                  <div class="job-card-header">
                    <h3 class="job-title" :title="job.title">
                      {{ job.title }}
                    </h3>
                    <div class="job-salary-score">
                      <span class="job-salary">{{ job.salary }}</span>
                      <span v-if="job.aiResult" class="inline-score-badge" :style="getScoreStyle(job.aiResult.score)">
                        <el-icon style="margin-right: 4px; font-size: 13px;"><Bot /></el-icon>{{ job.aiResult.score }}分 · {{ job.aiResult.matchLevel }}
                      </span>
                    </div>
                  </div>
                  
                  <div class="job-card-info">
                    {{ [job.normalizedData?.city, job.normalizedData?.area].filter(Boolean).join('·') }} | {{ job.normalizedData?.experience || '不限' }} | {{ job.normalizedData?.degree || '不限' }}
                  </div>
                  
                  <div class="job-card-tags" v-if="(job.tags && job.tags.length > 0) || job.status === 'expired' || job.status === 'closed' || job.isHidden || job.isHeadhunter || job.normalizedData?.isHeadhunter">
                    <el-tag v-if="job.status === 'expired' || job.status === 'closed'" size="small" type="danger" effect="dark" style="border: none; padding: 0 6px; height: 20px; line-height: 20px;">失效</el-tag>
                    <el-tag v-if="job.isHidden" size="small" type="info" effect="dark" style="border: none; padding: 0 6px; height: 20px; line-height: 20px;">不合适</el-tag>
                    <el-tag v-if="job.isHeadhunter || job.normalizedData?.isHeadhunter" size="small" color="#fce4ec" style="color: #c2185b; border: 1px solid #f8bbd0; padding: 0 6px; height: 20px; line-height: 20px;">
                      代招客户<span v-if="job.clientCompanyName || job.normalizedData?.clientCompanyName">：{{ job.clientCompanyName || job.normalizedData.clientCompanyName }}</span>
                    </el-tag>
                    <span class="job-tag" v-for="(t, idx) in job.tags" :key="idx">{{ t }}</span>
                  </div>
                  
                  <div class="job-card-footer">
                    <div class="job-hr">
                      <span v-if="job.normalizedData?.hrName">{{ job.normalizedData.hrName }}</span>
                      <span v-if="job.normalizedData?.hrPosition">{{ job.normalizedData.hrName ? ' · ' : '' }}{{ job.normalizedData.hrPosition }}</span>
                    </div>
                    <div class="job-meta" style="display: flex; align-items: center; gap: 8px;">
                      <span class="job-date">{{ formatDate(job.normalizedData?.updateDate) }}</span>
                      <el-tag size="small" :type="getPlatformType(job.platform)">{{ job.platform }}</el-tag>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 猎头代招渠道岗位区（反向汇聚至目标甲方企业的统一出口） -->
              <div
                v-if="!company.isAgency && company.headhunterChannelJobs && company.headhunterChannelJobs.length > 0"
                class="headhunter-channel-section"
              >
                <div class="headhunter-channel-header">
                  <span>🤝 猎头代招渠道岗位（共 {{ company.headhunterChannelJobs.length }} 岗，由外部猎头代理招聘该企业）</span>
                </div>
                <div class="job-card-grid">
                  <div
                    class="job-card job-card-hh-channel"
                    :class="{ 'is-expired': job.status === 'expired' || job.status === 'closed', 'is-hidden': job.isHidden }"
                    v-for="job in company.headhunterChannelJobs"
                    :key="'hh-' + job.jobId"
                    @click="viewDetails(job)"
                  >
                    <div class="job-card-header">
                      <h3 class="job-title" :title="job.title">
                        {{ job.title }}
                      </h3>
                      <div class="job-salary-score">
                        <span class="job-salary">{{ job.salary }}</span>
                        <span v-if="job.aiResult" class="inline-score-badge" :style="getScoreStyle(job.aiResult.score)">
                          <el-icon style="margin-right: 4px; font-size: 13px;"><Bot /></el-icon>{{ job.aiResult.score }}分 · {{ job.aiResult.matchLevel }}
                        </span>
                      </div>
                    </div>
                    <div class="job-card-info">
                      {{ [job.normalizedData?.city, job.normalizedData?.area].filter(Boolean).join('·') }} | {{ job.normalizedData?.experience || '不限' }} | {{ job.normalizedData?.degree || '不限' }}
                    </div>
                    <div class="job-card-tags">
                      <el-tag size="small" color="#fff7ed" style="color: #c2410c; border: 1px solid #fed7aa; padding: 0 6px; height: 20px; line-height: 20px;">
                        猎头代理：{{ job.publisherCompanyName || job.companyName }}
                      </el-tag>
                      <span class="job-tag" v-for="(t, idx) in (job.tags || []).slice(0, 4)" :key="idx">{{ t }}</span>
                    </div>
                    <div class="job-card-footer">
                      <div class="job-hr">
                        <span v-if="job.normalizedData?.hrName">{{ job.normalizedData.hrName }}</span>
                        <span v-if="job.normalizedData?.hrPosition">{{ job.normalizedData.hrName ? ' · ' : '' }}{{ job.normalizedData.hrPosition }}</span>
                      </div>
                      <div class="job-meta" style="display: flex; align-items: center; gap: 8px;">
                        <span class="job-date">{{ formatDate(job.normalizedData?.updateDate) }}</span>
                        <el-tag size="small" :type="getPlatformType(job.platform)">{{ job.platform }}</el-tag>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </el-collapse-item>
        </el-collapse>
        <el-empty v-else-if="!loading" description="没有找到匹配的企业数据" />
        
        <!-- 分页组件 -->
        <div class="pagination-container" v-if="totalCompanies > 0">
          <el-pagination
            v-model:current-page="page"
            v-model:page-size="pageSize"
            :page-sizes="[10, 20, 50, 100]"
            :total="totalCompanies"
            layout="total, sizes, prev, pager, next, jumper"
            @size-change="handleSizeChange"
            @current-change="handleCurrentChange"
          />
        </div>
      </div>
    </el-card>

    <!-- 合并重复企业弹窗 -->
    <el-dialog
      v-model="mergeDialogVisible"
      title="🔗 合并重复企业到统一出口"
      width="560px"
      destroy-on-close
    >
      <div v-if="mergeSourceCompany" class="merge-dialog-body">
        <el-alert type="warning" :closable="false" show-icon style="margin-bottom: 16px;">
          <template #title>
            合并后，源企业的 4 平台明细、职位、背调笔记将全部迁移至目标企业，源企业名称自动沉淀为历史别名（后续抓取不再分裂）。
          </template>
        </el-alert>
        <div class="merge-source-box">
          <div class="merge-label">待合并的源企业（合并后将归入目标）：</div>
          <div class="merge-source-name">
            {{ mergeSourceCompany.companyFullName || mergeSourceCompany.companyName }}
            <el-tag v-if="mergeSourceCompany.brandName" size="small" type="info" style="margin-left: 6px;">
              {{ mergeSourceCompany.brandName }}
            </el-tag>
          </div>
        </div>
        <div style="margin-top: 16px;">
          <div class="merge-label">选择目标标准企业：</div>
          <el-select
            v-model="mergeTargetId"
            filterable
            remote
            reserve-keyword
            clearable
            placeholder="输入目标企业全称、简称或信用代码搜索..."
            :remote-method="searchMergeTargets"
            :loading="mergeSearchLoading"
            style="width: 100%;"
          >
            <el-option
              v-for="item in mergeTargetOptions"
              :key="item.id"
              :label="item.companyFullName || item.canonicalName"
              :value="item.id"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                <span>{{ item.companyFullName || item.canonicalName }}</span>
                <span style="font-size: 12px; color: #94a3b8;">
                  {{ item.creditCode ? '✓ 信用代码' : '' }} {{ item._count?.publishedJobs || 0 }}岗
                </span>
              </div>
            </el-option>
          </el-select>
        </div>
      </div>
      <template #footer>
        <el-button @click="mergeDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="merging" :disabled="!mergeTargetId" @click="confirmMerge">
          确认合并并沉淀别名
        </el-button>
      </template>
    </el-dialog>

    <!-- 模态框组件 -->
    <JobDetailDrawer ref="jobDetailDrawerRef" @status-changed="handleJobStatusChange" />
    <CompanyCompareModal ref="compareModalRef" />
    <CompanyAnalyticsModal ref="analyticsModalRef" @updated="fetchCompanies" />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Bot, SlidersHorizontal } from 'lucide-vue-next'
import { parseSalary } from '~/utils/companyAnalytics'

const viewTabs = [
  {
    key: 'recommended',
    label: '🎯 优质在招企业',
    desc: '近30天有活跃岗且 AI 评分 ≥ 65 分（自动排除黑名单）'
  },
  {
    key: 'active',
    label: '🔥 近期活跃企业',
    desc: '近30天内仍有常规在招岗位的企业'
  },
  {
    key: 'all',
    label: '📦 全部历史企业',
    desc: '包含全部历史收录与已失效归档的企业数据'
  }
]
const activeViewTab = ref('recommended')
const showMoreFilters = ref(false)
const tabCounts = ref({})
const currentViewTabInfo = computed(() => viewTabs.find(t => t.key === activeViewTab.value) || viewTabs[0])

const loading = ref(false)
const companies = ref([])
const totalCompanies = ref(0)
const searchQuery = ref('')
const page = ref(1)
const pageSize = ref(20)
const sortBy = ref('maxAiScore')
const agencyFilter = ref('direct')
const platformFilter = ref('all')
const cityFilter = ref('all')
const showBlacklisted = ref(false)

const activeMoreFilterCount = computed(() => {
  let count = 0
  if (agencyFilter.value !== 'direct') count++
  if (platformFilter.value !== 'all') count++
  if (cityFilter.value !== 'all') count++
  if (showBlacklisted.value) count++
  return count
})

const switchViewTab = (tabKey) => {
  activeViewTab.value = tabKey
  if (tabKey === 'recommended') {
    sortBy.value = 'maxAiScore'
  } else if (tabKey === 'active') {
    sortBy.value = 'activeJobs'
  } else {
    sortBy.value = 'totalJobs'
  }
  page.value = 1
  fetchCompanies()
}

const resetMoreFilters = () => {
  agencyFilter.value = 'direct'
  platformFilter.value = 'all'
  cityFilter.value = 'all'
  showBlacklisted.value = false
  page.value = 1
  fetchCompanies()
}

const jobDetailDrawerRef = ref(null)
const compareModalRef = ref(null)
const analyticsModalRef = ref(null)

// 企业横向对比状态
const comparedCompanies = ref([])

const isCompanyCompared = (company) => {
  return comparedCompanies.value.some(c => c.companyName === company.companyName)
}

const toggleCompareCompany = (company, checked) => {
  if (checked) {
    if (comparedCompanies.value.length >= 4) {
      ElMessage.warning('最多同时选择 4 家企业进行对比')
      return
    }
    if (!isCompanyCompared(company)) {
      comparedCompanies.value.push(company)
      ElMessage.success(`已添加「${company.companyName}」至对比池 (${comparedCompanies.value.length}/4)`)
    }
  } else {
    comparedCompanies.value = comparedCompanies.value.filter(c => c.companyName !== company.companyName)
  }
}

const clearCompared = () => {
  comparedCompanies.value = []
}

const openCompareModal = () => {
  if (comparedCompanies.value.length < 2) {
    ElMessage.warning('请勾选至少 2 家企业进行横向对比')
    return
  }
  if (compareModalRef.value) {
    compareModalRef.value.open(comparedCompanies.value)
  }
}

const openAnalyticsModal = (company) => {
  if (analyticsModalRef.value) {
    analyticsModalRef.value.open(company)
  }
}

// 快速雷达指标辅助函数
const getCompanyRecent30d = (company) => {
  const jobs = company.jobs || []
  const ms30d = 30 * 24 * 60 * 60 * 1000
  const now = Date.now()
  return jobs.filter(j => {
    const t = j.firstSeen ? new Date(j.firstSeen).getTime() : (j.createdAt ? new Date(j.createdAt).getTime() : now)
    return (now - t) <= ms30d
  }).length
}

const getCompanyHeat = (company) => {
  const jobs = company.jobs || []
  if (!jobs.length) return { score: 0, text: '无在招', color: '#94a3b8' }
  const recent30d = getCompanyRecent30d(company)
  const score = Math.min(100, Math.round((recent30d / jobs.length) * 100))
  if (score >= 60) return { score, text: '扩招旺季', color: '#ea580c' }
  if (score >= 30) return { score, text: '平稳补招', color: '#16a34a' }
  return { score, text: '招聘放缓', color: '#64748b' }
}

const getCompanySalary = (company) => {
  const jobs = company.jobs || []
  const valid = []
  for (const j of jobs) {
    const { minK, maxK } = parseSalary(j.salary)
    if (minK !== null && maxK !== null) {
      valid.push({ minK, maxK })
    }
  }
  if (!valid.length) return '面议'
  const avgMin = Math.round(valid.reduce((acc, s) => acc + s.minK, 0) / valid.length)
  const avgMax = Math.round(valid.reduce((acc, s) => acc + s.maxK, 0) / valid.length)
  return `${avgMin}~${avgMax}K`
}

const getPlatformType = (plat) => {
  if (!plat) return 'info'
  if (plat.includes('Boss')) return 'success'
  if (plat.includes('51job')) return 'warning'
  if (plat.includes('猎聘')) return 'danger'
  if (plat.includes('智联')) return 'primary'
  return 'info'
}

// 格式化日期
const formatDate = (dateStr) => {
  if (!dateStr) return ''
  try {
    return new Date(dateStr).toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric'
    })
  } catch (e) {
    return dateStr
  }
}

const getScoreStyle = (score) => {
  if (!score) return { backgroundColor: '#fee2e2', color: '#b91c1c', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }
  if (score >= 80) return { backgroundColor: '#dcfce3', color: '#15803d', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' } // High match (Green)
  if (score >= 60) return { backgroundColor: '#ffedd5', color: '#c2410c', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' } // Mid match (Orange)
  return { backgroundColor: '#fee2e2', color: '#b91c1c', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' } // Low match (Red)
}

const viewDetails = (job) => {
  if (jobDetailDrawerRef.value) {
    jobDetailDrawerRef.value.open(job)
  }
}

const handleJobStatusChange = (jobData, status) => {
  if (status === 'expired') {
    companies.value.forEach(company => {
      if (company.jobs) {
        const job = company.jobs.find(j => j.jobId === jobData.jobId)
        if (job) {
          job.status = 'expired'
        }
      }
    })
  }
}

const unlinkedCount = ref(0)
const backfilling = ref(false)
const mergeDialogVisible = ref(false)
const mergeSourceCompany = ref(null)
const mergeTargetId = ref('')
const mergeTargetOptions = ref([])
const mergeSearchLoading = ref(false)
const merging = ref(false)

const runBackfill = async () => {
  backfilling.value = true
  try {
    const res = await $fetch('/api/companies/backfill', { method: 'POST' })
    if (res?.success) {
      ElMessage.success(res.message || '历史数据归并完成')
      unlinkedCount.value = 0
      await fetchCompanies()
    } else {
      ElMessage.error(res?.error || '归并失败')
    }
  } catch (error) {
    console.error('Failed to run backfill:', error)
    ElMessage.error('历史数据归并失败')
  } finally {
    backfilling.value = false
  }
}

const openMergeDialog = async (company) => {
  mergeSourceCompany.value = company
  mergeTargetId.value = ''
  mergeTargetOptions.value = []
  mergeDialogVisible.value = true
  await searchMergeTargets(company.brandName || company.companyName || '')
}

const searchMergeTargets = async (keyword) => {
  mergeSearchLoading.value = true
  try {
    const res = await $fetch('/api/companies', {
      params: {
        mode: 'options',
        query: keyword || '',
        excludeId: mergeSourceCompany.value?.canonicalId || ''
      }
    })
    if (res?.success) {
      mergeTargetOptions.value = res.data || []
    }
  } catch (error) {
    console.error('Failed to search merge targets:', error)
  } finally {
    mergeSearchLoading.value = false
  }
}

const confirmMerge = async () => {
  if (!mergeSourceCompany.value?.canonicalId || !mergeTargetId.value) return
  merging.value = true
  try {
    const res = await $fetch('/api/companies/merge', {
      method: 'POST',
      body: {
        sourceCanonicalId: mergeSourceCompany.value.canonicalId,
        targetCanonicalId: mergeTargetId.value
      }
    })
    if (res?.success) {
      ElMessage.success(res.message || '合并成功')
      mergeDialogVisible.value = false
      await fetchCompanies()
    } else {
      ElMessage.error(res?.error || '合并失败')
    }
  } catch (error) {
    console.error('Failed to merge companies:', error)
    ElMessage.error('合并失败')
  } finally {
    merging.value = false
  }
}

const changeEntityType = async (company, newType) => {
  const prevType = company.entityType || (company.isAgency ? 'agency' : 'employer')
  company.entityType = newType
  company.isAgency = newType === 'agency'
  try {
    const res = await $fetch('/api/companies/agency', {
      method: 'PUT',
      body: {
        canonicalId: company.canonicalId || undefined,
        companyName: company.companyName,
        entityType: newType,
        isAgency: newType === 'agency'
      }
    })
    if (res.success) {
      const labelMap = { employer: '直招企业', mixed: '混合型企业', agency: '猎头/代招机构' }
      ElMessage.success(`已锁定为「${labelMap[newType] || newType}」`)
      // 按当前筛选条件决定是否从视图中移除
      const shouldHide =
        (agencyFilter.value === 'direct' && newType === 'agency') ||
        (agencyFilter.value === 'employer' && newType !== 'employer') ||
        (agencyFilter.value === 'mixed' && newType !== 'mixed') ||
        (agencyFilter.value === 'agency' && newType !== 'agency')
      if (shouldHide) {
        const index = companies.value.findIndex(c => (c.canonicalId || c.companyName) === (company.canonicalId || company.companyName))
        if (index !== -1) {
          companies.value.splice(index, 1)
          totalCompanies.value = Math.max(0, totalCompanies.value - 1)
        }
      }
    } else {
      ElMessage.error(res.error || '更新失败')
      company.entityType = prevType
      company.isAgency = prevType === 'agency'
    }
  } catch (error) {
    console.error('Failed to change entityType:', error)
    ElMessage.error('更新失败')
    company.entityType = prevType
    company.isAgency = prevType === 'agency'
  }
}

const fetchCompanies = async () => {
  loading.value = true
  try {
    const res = await $fetch('/api/companies', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        query: searchQuery.value,
        viewTab: activeViewTab.value,
        includeTabCounts: 'true',
        sortBy: sortBy.value,
        showBlacklisted: showBlacklisted.value,
        agencyFilter: agencyFilter.value,
        platformFilter: platformFilter.value,
        cityFilter: cityFilter.value
      }
    })

    if (res.success) {
      companies.value = res.data || []
      totalCompanies.value = res.total || 0
      unlinkedCount.value = res.unlinkedCount || 0
      if (res.tabCounts) {
        tabCounts.value = res.tabCounts
      }
    }
  } catch (error) {
    console.error('Failed to fetch companies:', error)
    ElMessage.error('获取企业数据失败')
  } finally {
    loading.value = false
  }
}

const handleFilterChange = () => {
  page.value = 1
  fetchCompanies()
}

const handleSizeChange = (val) => {
  pageSize.value = val
  page.value = 1
  fetchCompanies()
  scrollToTop()
}

const handleCurrentChange = (val) => {
  page.value = val
  fetchCompanies()
  scrollToTop()
}

const scrollToTop = () => {
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

// 搜索防抖
let searchTimeout = null
watch(searchQuery, () => {
  clearTimeout(searchTimeout)
  searchTimeout = setTimeout(() => {
    handleFilterChange()
  }, 300)
})

onMounted(() => {
  fetchCompanies()
})
</script>

<style scoped>
.companies-page {
  padding: 0;
}

.pagination-container {
  margin-top: 24px;
  display: flex;
  justify-content: flex-end;
}

.card-header-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.view-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  background: #f1f5f9;
  padding: 4px;
  border-radius: 10px;
  flex-wrap: wrap;
}

.view-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #475569;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.view-tab-btn:hover {
  color: #0f172a;
  background: rgba(255, 255, 255, 0.6);
}

.view-tab-btn.is-active {
  background: #ffffff;
  color: #007aff;
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

.tab-count {
  font-size: 11.5px;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(100, 116, 139, 0.12);
  color: #64748b;
  font-weight: 600;
}

.view-tab-btn.is-active .tab-count {
  background: rgba(0, 122, 255, 0.12);
  color: #007aff;
}

.header-right-tools {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.more-filters-panel {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding-top: 10px;
  border-top: 1px dashed #e2e8f0;
}

.company-title-wrapper {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  padding-right: 15px;
}

.company-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.company-name {
  font-weight: 600;
  font-size: 16px;
  color: #303133;
}

.is-agency-name {
  color: #c2185b;
}

.company-brand-sub {
  font-weight: 500;
  font-size: 14px;
  color: #409eff;
  margin-left: 6px;
}

.company-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.platform-tags {
  display: flex;
  gap: 6px;
}

/* Quick Radar Bar */
.company-quick-radar {
  background: #f8fafc;
  border-radius: 8px;
  padding: 10px 16px;
  border: 1px solid #e2e8f0;
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

.radar-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.radar-label {
  font-size: 12px;
  color: #64748b;
}

.radar-val {
  font-size: 13px;
  font-weight: 700;
  color: #0f172a;
}

.radar-divider {
  width: 1px;
  height: 14px;
  background: #cbd5e1;
}

.company-content {
  padding: 10px 0;
}


.job-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
}

.job-card {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 16px;
  cursor: pointer;
  transition: all 0.2s ease;
  background-color: #fff;
  display: flex;
  flex-direction: column;
}

.job-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
  border-color: #cbd5e1;
}

.job-card.is-expired {
  opacity: 0.6;
  background-color: #fafafa;
}

.job-card.is-hidden {
  opacity: 0.5;
  background-color: #f5f5f5;
  border-style: dashed;
}

.job-card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 8px;
}

.job-title {
  font-size: 16px;
  font-weight: 600;
  color: #1e293b;
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 250px;
}

.job-salary-score {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  flex-shrink: 0;
}

.inline-score-badge {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  font-weight: 600;
  display: flex;
  align-items: center;
  white-space: nowrap;
}

.job-salary {
  font-size: 16px;
  font-weight: bold;
  color: #f56c6c;
}

.job-card-info {
  font-size: 14px;
  color: #64748b;
  margin-bottom: 12px;
}

.job-card-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.job-tag {
  background: #f1f5f9;
  color: #475569;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.job-card-footer {
  margin-top: auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 10px;
  border-top: 1px solid #f1f5f9;
}

.job-hr {
  font-size: 13px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 55%;
}

.job-date {
  font-size: 12px;
  color: #94a3b8;
}

.agency-clients-bar {
  display: flex;
  align-items: center;
  background: #fff1f2;
  border: 1px solid #fecdd3;
  padding: 6px 12px;
  border-radius: 6px;
  margin-bottom: 12px;
  font-size: 13px;
}

.agency-clients-label {
  font-weight: 600;
  color: #be123c;
  flex-shrink: 0;
}

.agency-clients-text {
  color: #9f1239;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.headhunter-channel-section {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px dashed #fed7aa;
}

.headhunter-channel-header {
  font-size: 13px;
  font-weight: 600;
  color: #c2410c;
  background: #fff7ed;
  border: 1px solid #ffedd5;
  border-radius: 6px;
  padding: 6px 12px;
  margin-bottom: 12px;
}

.job-card-hh-channel {
  border-color: #fed7aa;
  background: #fffbf5;
}

.merge-source-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 12px;
}

.merge-label {
  font-size: 13px;
  color: #64748b;
  margin-bottom: 6px;
}

.merge-source-name {
  font-size: 15px;
  font-weight: 600;
  color: #1e293b;
}
</style>
