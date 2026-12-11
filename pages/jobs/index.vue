<template>
  <div class="jobs-page">
    <el-card shadow="never" class="table-card">
      <!-- Toolbar -->
      <template #header>
        <div class="toolbar">
          <!-- 第一行：极简 Tab 分层 + 搜索 + 高级筛选开关 -->
          <div class="toolbar-row top-tab-row">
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
                <span class="tab-label">{{ tab.label }}</span>
                <span v-if="tabCounts[tab.key] !== undefined" class="tab-count">
                  {{ tabCounts[tab.key] }}
                </span>
              </button>
            </div>

            <div class="top-right-controls">
              <el-input
                v-model="keywordFilter"
                placeholder="搜索职位或公司"
                clearable
                style="width: 210px"
                @change="() => fetchJobs(false)"
              />
              <el-badge :value="activeAdvancedFilterCount" :hidden="activeAdvancedFilterCount === 0" type="primary">
                <el-button
                  :type="showAdvancedFilters ? 'primary' : 'default'"
                  plain
                  size="default"
                  @click="showAdvancedFilters = !showAdvancedFilters"
                >
                  <el-icon><SlidersHorizontal /></el-icon>&nbsp;高级筛选
                </el-button>
              </el-badge>
              <el-button type="primary" @click="() => fetchJobs(false)" :loading="loading">
                刷新
              </el-button>
            </div>
          </div>

          <!-- 可折叠的高级筛选面板（默认隐藏，保持界面极简） -->
          <div v-show="showAdvancedFilters" class="toolbar-row advanced-filters-panel">
            <div class="filters">
              <el-select v-model="platformFilter" placeholder="全部平台" style="width: 115px" @change="() => fetchJobs(false)">
                <el-option label="全部平台" value="all"></el-option>
                <el-option label="Boss直聘" value="Boss直聘"></el-option>
                <el-option label="前程无忧" value="51job"></el-option>
                <el-option label="智联招聘" value="智联"></el-option>
                <el-option label="猎聘" value="猎聘"></el-option>
              </el-select>
              <el-select v-model="cityFilter" placeholder="全部城市" style="width: 110px" @change="() => fetchJobs(false)">
                <el-option label="全部城市" value="all"></el-option>
                <el-option label="上海" value="310100"></el-option>
                <el-option label="杭州" value="330100"></el-option>
                <el-option label="深圳" value="440300"></el-option>
                <el-option label="苏州" value="320500"></el-option>
                <el-option label="北京" value="110100"></el-option>
                <el-option label="广州" value="440100"></el-option>
                <el-option label="南京" value="320100"></el-option>
                <el-option label="合肥" value="340100"></el-option>
                <el-option label="其他城市" value="other"></el-option>
              </el-select>
              <el-select v-model="educationFilter" placeholder="全部学历" style="width: 110px" @change="() => fetchJobs(false)">
                <el-option label="全部学历" value="all"></el-option>
                <el-option label="不限" value="不限"></el-option>
                <el-option label="大专" value="大专"></el-option>
                <el-option label="本科" value="本科"></el-option>
                <el-option label="硕士" value="硕士"></el-option>
                <el-option label="博士" value="博士"></el-option>
              </el-select>
              <el-select v-model="salaryFilter" placeholder="薪资范围" style="width: 115px" @change="() => fetchJobs(false)">
                <el-option label="全部薪资" value="all"></el-option>
                <el-option label="10k以下" value="0-10"></el-option>
                <el-option label="10k-20k" value="10-20"></el-option>
                <el-option label="20k-30k" value="20-30"></el-option>
                <el-option label="30k-50k" value="30-50"></el-option>
                <el-option label="50k以上" value="50-999"></el-option>
              </el-select>
              <el-select v-model="headhunterFilter" placeholder="招聘来源" style="width: 135px" @change="() => fetchJobs(false)">
                <el-option label="全部来源" value="all"></el-option>
                <el-option label="🏢 仅看直招" value="direct"></el-option>
                <el-option label="🤝 仅看猎头/外包" value="headhunter"></el-option>
              </el-select>
              <el-select v-model="hrActiveFilter" placeholder="HR活跃度" style="width: 130px" @change="() => fetchJobs(false)">
                <el-option label="全部活跃度" value="all"></el-option>
                <el-option label="🟢 HR活跃" value="active"></el-option>
                <el-option label="🟡 一般活跃" value="moderate"></el-option>
                <el-option label="🧟 僵尸岗" value="zombie"></el-option>
                <el-option label="⏳ 状态失效" value="stale"></el-option>
              </el-select>
              <el-select v-model="minAiScoreFilter" placeholder="AI 最低分" style="width: 125px" @change="() => fetchJobs(false)">
                <el-option label="不限评分" :value="0"></el-option>
                <el-option label="🤖 ≥ 70 分" :value="70"></el-option>
                <el-option label="🤖 ≥ 65 分" :value="65"></el-option>
                <el-option label="🤖 ≥ 60 分" :value="60"></el-option>
              </el-select>
              <el-select v-model="aiDiagnosisFilter" placeholder="AI诊断状态" style="width: 115px" @change="() => fetchJobs(false)">
                <el-option label="全部诊断" value="all"></el-option>
                <el-option label="已诊断" value="diagnosed"></el-option>
                <el-option label="未诊断" value="undiagnosed"></el-option>
              </el-select>
              <el-select v-model="lifecycleFilter" placeholder="时效筛选" style="width: 140px" @change="() => fetchJobs(false)">
                <el-option label="全部时效" value="all"></el-option>
                <el-option label="🟢 新发 (7天内)" value="new_7d"></el-option>
                <el-option label="⚡ 活跃 (3天内刷新)" value="active_3d"></el-option>
                <el-option label="🔥 活跃 (30天内)" value="new_30d"></el-option>
                <el-option label="⚠️ 常驻 (>60天)" value="stale_60d"></el-option>
              </el-select>
              <el-select v-model="sortBy" placeholder="排序方式" style="width: 155px" @change="() => fetchJobs(false)">
                <el-option label="🤖 AI 评分从高到低" value="aiScoreDesc"></el-option>
                <el-option label="🕒 最近变动" value="updatedAt"></el-option>
                <el-option label="✨ 最新首发" value="publishTime"></el-option>
                <el-option label="🔄 最新刷新" value="updateTime"></el-option>
                <el-option label="📥 最新收录" value="firstSeen"></el-option>
                <el-option label="🤖 AI 评分从低到高" value="aiScoreAsc"></el-option>
                <el-option label="💰 薪资从高到低" value="salaryDesc"></el-option>
                <el-option label="💴 薪资从低到高" value="salaryAsc"></el-option>
              </el-select>
              <el-checkbox v-model="filterShowBlacklisted" @change="() => fetchJobs(false)">
                显示拉黑
              </el-checkbox>
              <el-checkbox v-model="filterMissingDetail" @change="() => fetchJobs(false)">
                未抓取详情
              </el-checkbox>
              <el-button size="small" text type="info" @click="resetAdvancedFilters">重置筛选</el-button>
            </div>
          </div>
          
          <!-- 第二行：全选、当前视图说明、批量操作 -->
          <div class="toolbar-row bottom-row">
            <div class="filters-checkboxes">
              <el-checkbox 
                :model-value="isAllSelected" 
                :indeterminate="isIndeterminate" 
                @change="handleSelectAll"
              >
                全选 <span v-if="selectedJobIds.length > 0">({{ selectedJobIds.length }}/{{ jobList.length }})</span>
              </el-checkbox>
              <span class="view-tab-hint">
                {{ currentViewTabInfo.desc }} · 共 <strong>{{ total }}</strong> 条
              </span>
            </div>
            
            <div class="actions">
              <!-- 批量操作专区 (当勾选了职位时高亮显示) -->
              <template v-if="selectedJobIds.length > 0">
                <el-button type="warning" size="small" @click="handleBatchFavorite(true)" :loading="batchFavoriting">
                  <el-icon><Star /></el-icon>&nbsp;批量收藏 ({{ selectedJobIds.length }})
                </el-button>
                <el-button type="danger" size="small" @click="openBatchUnsuitableModal">
                  <el-icon><ThumbsDown /></el-icon>&nbsp;批量不合适 ({{ selectedJobIds.length }})
                </el-button>
                <el-button type="danger" size="small" @click="handleBatchDelete" :loading="batchDeleting">
                  <el-icon><Trash2 /></el-icon>&nbsp;批量删除 ({{ selectedJobIds.length }})
                </el-button>
              </template>

              <el-button type="primary" plain size="small" @click="handleAgentInspection">
                <el-icon><Sparkles /></el-icon>&nbsp;🤖 AI 智能巡检
              </el-button>
              <el-button v-if="!batchAnalyzing" type="success" size="small" @click="handleBatchAiDiagnosis" :disabled="loading && !batchOpening && !batchAnalyzing">
                <el-icon><Bot /></el-icon>&nbsp;批量 AI 诊断
              </el-button>
              <el-button v-else type="danger" size="small" @click="cancelBatchAiDiagnosis">
                <el-icon><Loader2 class="is-loading" /></el-icon>&nbsp;取消诊断
              </el-button>
              
              <el-button :type="refreshRunning ? 'primary' : 'info'" plain size="small" @click="openRefreshQueueModal">
                <el-icon><RefreshCw :class="{ 'is-loading': refreshRunning }" /></el-icon>&nbsp;{{ refreshRunning ? `循环更新中 (${refreshDoneCount})` : '全量循环更新' }}
              </el-button>

              <el-button v-if="!batchOpening" type="warning" size="small" @click="handleBatchOpenUrls" :disabled="loading && !batchOpening && !batchAnalyzing">
                <el-icon><ExternalLink /></el-icon>&nbsp;批量打开网页
              </el-button>
              <el-button v-else type="danger" size="small" @click="cancelBatchOpenUrls">
                <el-icon><Loader2 class="is-loading" /></el-icon>&nbsp;取消打开
              </el-button>
            </div>
          </div>
        </div>
      </template>

      <!-- Job List (Full width cards like the extension) -->
      <client-only>
        <div class="job-list-vertical">
          <el-empty v-if="jobList.length === 0 && !loading" description="暂无符合条件的职位" />
          
          <div 
            v-else
            class="job-card-wide" 
            v-for="job in jobList" 
            :key="job.id || job.jobId"
            :id="'job-card-' + job.jobId"
            :class="{'is-blacklisted': job.isBlacklisted, 'is-hidden': job.isHidden, 'is-selected': selectedJobIds.includes(job.id)}"
            @click="viewDetails(job)"
          >
            <!-- Header: Selection Checkbox + Title & Salary -->
            <div class="job-header">
              <div class="job-select-checkbox" @click.stop>
                <el-checkbox
                  :model-value="selectedJobIds.includes(job.id)"
                  @change="(val) => handleJobCheckChange(job.id, val)"
                />
              </div>
              <span class="job-title">{{ job.title }}</span>
              <span class="job-salary">{{ job.salary }}</span>
              
              <!-- AI Score Badge (Top Right) -->
              <div v-if="job.aiResult" class="card-score-badge" :style="getScoreStyle(job.aiResult.score)">
                {{ job.aiResult.score }}<span style="font-size: 12px; font-weight: normal; margin-left: 2px;">分</span>
              </div>
            </div>

            <!-- Company -->
            <div class="job-company">
              <span class="company-link" :title="job.companyFullName && job.companyFullName !== job.companyName ? `主体全称：${job.companyFullName}（品牌名：${job.companyName}）` : (job.companyFullName || job.companyName)">
                {{ job.companyFullName || job.companyName }}
                <span 
                  v-if="job.companyName && job.companyFullName && job.companyName !== job.companyFullName" 
                  class="company-brand-sub"
                >
                  ({{ job.companyName }})
                </span>
              </span>
            </div>

            <!-- Tags -->
            <div class="job-tags">
              <!-- Special status badges -->
              <el-tag v-if="job.status === JobStatus.EXPIRED" type="danger" size="small" effect="dark" style="border: none;">已失效</el-tag>
              
              <!-- 智能时效诊断标记 (结合首发时间、刷新状态与挂牌天数) -->
              <el-tooltip
                placement="top"
                :content="getJobDiagnosis(job).advice"
                :show-after="300"
              >
                <span 
                  class="tag-item job-lifecycle-badge"
                  :style="{ 
                    color: getJobDiagnosis(job).badgeColor, 
                    backgroundColor: getJobDiagnosis(job).badgeBg, 
                    borderColor: getJobDiagnosis(job).badgeColor + '55' 
                  }"
                >
                  {{ getJobDiagnosis(job).badgeText }}
                </span>
              </el-tooltip>

              <template v-if="job.isHidden && job.tags && Array.isArray(job.tags) && job.tags.length > 0">
                <el-tag v-for="(t, idx) in job.tags" :key="'reason-'+idx" type="info" size="small" effect="dark" style="border: none;">
                  🚫 {{ t }}
                </el-tag>
              </template>

              <!-- Regular info tags -->
              <span class="tag-item">{{ job.platform }}</span>
              <span class="tag-item" v-if="job.normalizedData?.city || job.location">
                {{ [job.normalizedData?.city, job.normalizedData?.area, job.normalizedData?.businessDistrict].filter(Boolean).join('·') }}
              </span>
              <span class="tag-item">{{ job.normalizedData?.experience || '不限' }}</span>
              <span class="tag-item">{{ job.normalizedData?.degree || '不限' }}</span>
              <!-- Dynamically render first few tags if available -->
              <template v-if="job.normalizedData?.skills?.length">
                <span class="tag-item" v-for="(tag, idx) in job.normalizedData.skills.slice(0, 5)" :key="idx">{{ tag }}</span>
              </template>
              <template v-else-if="job.normalizedData?.welfareList?.length">
                <span class="tag-item" v-for="(tag, idx) in job.normalizedData.welfareList.slice(0, 5)" :key="idx">{{ tag }}</span>
              </template>
              <!-- 猎头/代招标签，如果前面有其他标签，加一点间隔 -->
              <span class="tag-item" style="background-color: #fce4ec; color: #c2185b; border: 1px solid #f8bbd0;" v-if="job.isHeadhunter || job.normalizedData?.isHeadhunter">
                🤝 猎头代招<span v-if="job.clientCompanyName || job.normalizedData?.clientCompanyName"> ➔ 客户: {{ job.clientCompanyName || job.normalizedData?.clientCompanyName }}</span><span v-if="job.clientIndustry || job.normalizedData?.clientIndustry"> ({{ job.clientIndustry || job.normalizedData?.clientIndustry }})</span>
              </span> 
              <!-- 跨平台重复在招岗位标签 -->
              <span class="tag-item" style="background-color: #e0f2fe; color: #0284c7; border: 1px solid #bae6fd;" v-if="job.otherPlatforms && job.otherPlatforms.length > 0">🔗 跨平台同岗 ({{ job.otherPlatforms.join('/') }})</span>
            </div>

            <!-- Meta Info & Lifecycle Timeline Tooltip -->
            <div class="job-meta">
              <el-tooltip placement="bottom" :show-after="150" effect="light">
                <template #content>
                  <div class="timeline-tooltip-content">
                    <div class="timeline-tooltip-title">📅 职位时效与生命周期脉络</div>
                    <div class="timeline-tooltip-list">
                      <div v-for="(t, idx) in getTimeline(job)" :key="idx" class="timeline-tooltip-item">
                        <span class="step-dot" :class="t.tagType"></span>
                        <div class="step-content">
                          <div class="step-header">
                            <span class="step-label">{{ t.title }}</span>
                            <span class="step-val">{{ t.date }} ({{ t.relative }})</span>
                          </div>
                          <div class="step-desc">{{ t.desc }}</div>
                        </div>
                      </div>
                    </div>
                    <div class="timeline-tooltip-tip">💡 {{ getJobDiagnosis(job).advice }}</div>
                  </div>
                </template>
                <div class="meta-time-trigger">
                  <span class="meta-item meta-time-highlight">
                    🕒 首发: {{ formatDisplayDate(getPublishDate(job)) || '未知' }}
                  </span>
                  <span class="meta-item meta-time-highlight" v-if="getUpdateDate(job)">
                    · 刷新: {{ formatTimeAgo(getUpdateDate(job)) }}
                  </span>
                  <span class="meta-timeline-hint">🔍 时效脉络</span>
                </div>
              </el-tooltip>
              <span class="meta-item meta-job-status">状态: {{ job.normalizedData?.jobStatus || job.status || '-' }}</span>
            </div>

            <div class="dashed-divider"></div>

            <!-- Footer Actions -->
            <div class="job-footer">
              <div class="footer-left">
                <el-button round size="small" :color="job.isFavorited ? '#ea580c' : '#f1f5f9'" :style="{ color: job.isFavorited ? '#fff' : '#64748b', border: job.isFavorited ? 'none' : '1px solid #cbd5e1' }" @click.stop="toggleFavorite(job)">{{ job.isFavorited ? '⭐ 已收藏' : '☆ 收藏' }}</el-button>
                <el-button round size="small" color="#e74c3c" style="color: #fff;" @click.stop="openUnsuitableModal(job)">👎 不合适</el-button>
                <el-button round size="small" :color="job.isBlacklisted ? '#e11d48' : '#95a5a6'" style="color: #fff;" @click.stop="toggleBlacklist(job)">{{ job.isBlacklisted ? '⛔ 已拉黑' : '⛔ 拉黑' }}</el-button>
                <el-button round size="small" color="#e74c3c" style="color: #fff;" @click.stop="handleDeleteJob(job)">删除</el-button>
              </div>
              <div class="footer-right">
                <el-button round size="small" color="#27ae60" style="color: #fff;" @click.stop>📅 面试</el-button>
                <el-button 
                  round 
                  size="small" 
                  color="#9b59b6" 
                  style="color: #fff;" 
                  :loading="analyzingIds.includes(job.jobId)"
                  @click.stop="handleAiDiagnosis(job)"
                >🤖 AI 诊断</el-button>
                <el-button round size="small" type="primary" plain @click.stop="copyJobInfo(job)"><el-icon><Copy /></el-icon>&nbsp;一键复制</el-button>
                <a 
                  :href="job.normalizedData?.jobUrl || job.jobUrl" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  style="text-decoration: none; margin-left: 12px;" 
                  class="detail-link"
                  @click.stop
                >
                  <el-button round size="small" color="#3498db" style="color: #fff;">详情 🔗</el-button>
                </a>
              </div>
            </div>
          </div>

          <!-- Intersection Observer Trigger -->
          <div ref="loadMoreTrigger" class="observer-trigger" style="height: 10px; width: 100%;"></div>

          <div v-if="loading" class="loading-more">
            <el-icon class="is-loading"><Loader2 /></el-icon> 正在加载更多数据...
          </div>
          <div v-if="!hasMore && jobList.length > 0" class="no-more">
            已经到底啦 ~
          </div>
        </div>
        
        <template #fallback>
          <div style="padding: 20px; text-align: center;">加载中...</div>
        </template>
      </client-only>
    </el-card>

    <!-- 不合适标签弹窗 (支持单选与批量) -->
    <el-dialog 
      v-model="unsuitableModalVisible" 
      :title="isBatchUnsuitable ? `批量标记为不合适 (已选 ${selectedJobIds.length} 个职位)` : '标记为不合适'" 
      width="400px" 
      destroy-on-close
    >
      <div style="margin-bottom: 15px; color: #7f8c8d; font-size: 14px;">选择或输入不合适的原因：</div>
      <div style="display: flex; flex-wrap: wrap; gap: 8px;">
        <el-button 
          v-for="tag in predefinedTags" 
          :key="tag"
          size="small"
          :type="selectedTags.includes(tag) ? 'primary' : 'default'"
          @click="toggleTag(tag)"
        >
          {{ tag }}
        </el-button>
      </div>
      <div style="margin-top: 15px;">
        <el-input 
          v-model="customTagInput" 
          placeholder="其他原因 (按回车添加)"
          @keyup.enter="addCustomTag"
        />
      </div>
      <div style="margin-top: 15px; display: flex; flex-wrap: wrap; gap: 8px;" v-if="selectedTags.length > 0">
        <el-tag
          v-for="tag in selectedTags"
          :key="tag"
          closable
          type="primary"
          @close="removeTag(tag)"
        >
          {{ tag }}
        </el-tag>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="unsuitableModalVisible = false">取消</el-button>
          <el-button type="danger" @click="saveUnsuitableTags" :loading="savingTags">保存并隐藏</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 全量循环保鲜更新控制台 -->
    <el-dialog
      v-model="refreshModalVisible"
      title="🔄 全量循环保鲜更新控制台"
      width="680px"
      :close-on-click-modal="!refreshRunning"
    >
      <div class="refresh-modal-body">
        <el-tabs v-model="refreshModalTab" @tab-change="handleRefreshTabChange">
          <!-- Tab 1: 手动循环更新（清存量主力） -->
          <el-tab-pane label="🎯 手动循环更新（清存量主力）" name="manual">
            <el-alert
              type="info"
              :closable="false"
              show-icon
              style="margin-bottom: 12px;"
            >
              <template #title>
                按平台全量轮转常规在招岗（从未核验优先 → 最久未核验优先）。开启后由浏览器扩展后台静默抓取并自动关闭页面，在招刷新时间、已下架自动归档；随时可点「停止」，下次自动从断点接着跑，遇风控自动暂停。
              </template>
            </el-alert>

            <div class="refresh-controls-grid">
              <div class="refresh-control-item">
                <span class="rc-label">目标平台</span>
                <el-select v-model="refreshPlatform" size="small" style="width: 100%;" :disabled="refreshRunning" @change="fetchRefreshQueue">
                  <el-option label="Boss直聘" value="Boss直聘" />
                  <el-option label="猎聘" value="猎聘" />
                  <el-option label="智联招聘" value="智联" />
                  <el-option label="前程无忧 (51job)" value="51job" />
                  <el-option label="全部平台交替轮转" value="all" />
                </el-select>
              </div>
              <div class="refresh-control-item">
                <span class="rc-label">循环周期</span>
                <el-select v-model="refreshCycleDays" size="small" style="width: 100%;" :disabled="refreshRunning" @change="fetchRefreshQueue">
                  <el-option label="7 天一轮（推荐）" :value="7" />
                  <el-option label="14 天一轮" :value="14" />
                  <el-option label="30 天一轮" :value="30" />
                  <el-option label="不限天数（强制全量重跑）" :value="0" />
                </el-select>
              </div>
              <div class="refresh-control-item">
                <span class="rc-label">运行方式</span>
                <el-select v-model="refreshRunMode" size="small" style="width: 100%;" :disabled="refreshRunning">
                  <el-option label="♾️ 持续运行（手动点停 / 遇风控自动停）" value="continuous" />
                  <el-option label="限量 20 岗后停止" value="20" />
                  <el-option label="限量 50 岗后停止" value="50" />
                  <el-option label="限量 100 岗后停止" value="100" />
                </el-select>
              </div>
              <div class="refresh-control-item">
                <span class="rc-label">打开间隔（防风控节奏）</span>
                <el-select v-model="refreshSpeedPreset" size="small" style="width: 100%;" :disabled="refreshRunning">
                  <el-option label="常规节奏（2.5 ~ 4.5 秒/岗）" value="normal" />
                  <el-option label="稳妥节奏（4.0 ~ 7.0 秒/岗，推荐）" value="safe" />
                  <el-option label="保守节奏（6.0 ~ 10.0 秒/岗）" value="conservative" />
                </el-select>
              </div>
            </div>

            <div v-loading="refreshQueueLoading" class="refresh-queue-summary">
              <!-- 本轮覆盖进度看板 -->
              <div class="cycle-stats-grid">
                <div class="cycle-stat-card">
                  <span class="cs-label">全量在招</span>
                  <span class="cs-value">{{ refreshStats.totalActive }}</span>
                </div>
                <div class="cycle-stat-card">
                  <span class="cs-label">本轮已核验</span>
                  <span class="cs-value is-primary">{{ refreshStats.checkedInCycle }}</span>
                </div>
                <div class="cycle-stat-card">
                  <span class="cs-label">本轮剩余</span>
                  <span class="cs-value is-warning">{{ refreshStats.remainingInCycle }}</span>
                </div>
                <div class="cycle-stat-card">
                  <span class="cs-label">从未核验</span>
                  <span class="cs-value">{{ refreshStats.neverChecked }}</span>
                </div>
                <div class="cycle-stat-card">
                  <span class="cs-label">今日已核验</span>
                  <span class="cs-value is-success">{{ refreshStats.checkedToday }}</span>
                </div>
                <div class="cycle-stat-card">
                  <span class="cs-label">今日已下架</span>
                  <span class="cs-value is-danger">{{ refreshStats.expiredToday }}</span>
                </div>
              </div>

              <div v-if="refreshCycleDays > 0" class="cycle-progress-bar-wrap">
                <div class="cpb-header">
                  <span>本轮（{{ refreshCycleDays }}天）全量核验进度</span>
                  <strong>{{ cycleCompletionPercent }}%（{{ refreshStats.checkedInCycle }} / {{ refreshStats.totalActive }}）</strong>
                </div>
                <el-progress :percentage="cycleCompletionPercent" :stroke-width="8" :show-text="false" />
              </div>

              <!-- 风控熔断提醒 -->
              <el-alert
                v-if="refreshRiskPaused"
                type="error"
                show-icon
                :closable="true"
                style="margin-bottom: 10px;"
                @close="refreshRiskPaused = false"
              >
                <template #title>
                  🚨 检测到平台风控，已自动暂停：{{ refreshRiskMessage }}（请在原平台完成验证后继续）
                </template>
              </el-alert>

              <!-- 本次运行实时看板 -->
              <div v-if="refreshRunning || refreshDoneCount > 0" class="refresh-progress-box">
                <el-progress
                  v-if="refreshRunMode !== 'continuous'"
                  :percentage="refreshRunTargetCount > 0 ? Math.min(100, Math.round((refreshDoneCount / refreshRunTargetCount) * 100)) : 0"
                  :status="refreshRunning ? '' : (refreshRiskPaused ? 'exception' : 'success')"
                />
                <div class="progress-text">
                  <span v-if="refreshRunning">
                    ⏳ 正在静默打开第 <strong>{{ refreshDoneCount + 1 }}</strong> 岗：{{ refreshCurrentJobLabel }}
                  </span>
                  <span v-else>
                    {{ refreshRiskPaused ? '⚠️ 因触发风控已自动暂停' : '✅ 本次更新已结束' }}，共触发 <strong>{{ refreshDoneCount }}</strong> 岗
                  </span>
                </div>
                <div class="live-sync-counters">
                  <el-tag size="small" type="info">本次已触发 {{ refreshDoneCount }}</el-tag>
                  <el-tag size="small" type="success">实时回传在招 {{ refreshLiveActiveCount }}</el-tag>
                  <el-tag size="small" type="danger">实时发现下架 {{ refreshLiveExpiredCount }}</el-tag>
                </div>
              </div>

              <!-- 下一批待更新队列预览 -->
              <div v-if="refreshQueueJobs.length > 0" class="refresh-preview-wrap">
                <div class="rp-header">即将轮转的下一批队列（预览前 {{ refreshQueueJobs.length }} 岗）</div>
                <div class="refresh-preview-list">
                  <div v-for="(item, idx) in refreshQueueJobs" :key="item.id" class="refresh-preview-item">
                    <span class="rp-idx">{{ idx + 1 }}.</span>
                    <span class="rp-title">{{ item.title }}</span>
                    <span class="rp-company">{{ item.companyName }}</span>
                    <el-tag size="small" :type="getPlatformType(item.platform)">{{ item.platform }}</el-tag>
                    <el-tag size="small" :type="item.lastCheckedAt ? 'info' : 'warning'">
                      {{ formatLastCheckedLabel(item.lastCheckedAt) }}
                    </el-tag>
                  </div>
                </div>
              </div>
              <el-empty v-else-if="!refreshQueueLoading" description="太棒了！当前平台在本轮周期内已全部核验完成" :image-size="60" />
            </div>
          </el-tab-pane>

          <!-- Tab 2: 后台定时自动循环 -->
          <el-tab-pane label="⏰ 后台定时自动循环" name="auto">
            <el-alert
              type="info"
              :closable="false"
              show-icon
              style="margin-bottom: 12px;"
            >
              <template #title>
                建议先用「手动循环更新」跑完存量数据，再开启此处开关。开启后由浏览器扩展后台定时唤醒，共用同一套环形游标静默抽检，关闭本网页也能继续运行；命中风控时自动对单平台熔断并弹出桌面通知。
              </template>
            </el-alert>

            <el-alert
              v-if="!autoCycleExtConnected && !autoCycleLoading"
              type="warning"
              :closable="false"
              show-icon
              style="margin-bottom: 12px;"
            >
              <template #title>
                未检测到浏览器扩展后台响应。请先在 chrome://extensions 重载扩展，并按 F5 刷新当前页面。
              </template>
              <div style="margin-top: 6px;">
                <el-button size="small" type="warning" plain @click="fetchAutoCycleState">重新检测扩展连接</el-button>
              </div>
            </el-alert>

            <div v-loading="autoCycleLoading" class="auto-cycle-panel">
              <div class="auto-cycle-switch-row">
                <div>
                  <div class="ac-title">启用后台定时全量循环</div>
                  <div class="ac-sub">默认关闭，存量清理完毕后按需开启</div>
                </div>
                <el-switch
                  v-model="autoCycleConfig.enabled"
                  active-text="已开启"
                  inactive-text="已关闭"
                  :disabled="!autoCycleExtConnected"
                />
              </div>

              <div class="auto-cycle-field">
                <span class="rc-label">参与轮转的平台（多平台将自动交替执行）</span>
                <el-checkbox-group v-model="autoCycleConfig.platforms" :disabled="!autoCycleExtConnected" style="margin-top: 6px;">
                  <el-checkbox label="Boss直聘">Boss直聘</el-checkbox>
                  <el-checkbox label="猎聘">猎聘</el-checkbox>
                  <el-checkbox label="智联">智联招聘</el-checkbox>
                  <el-checkbox label="51job">前程无忧 (51job)</el-checkbox>
                </el-checkbox-group>
              </div>

              <div class="refresh-controls-grid" style="margin-top: 12px;">
                <div class="refresh-control-item">
                  <span class="rc-label">定时唤醒间隔</span>
                  <el-select v-model="autoCycleConfig.intervalMinutes" size="small" style="width: 100%;" :disabled="!autoCycleExtConnected">
                    <el-option label="每 15 分钟一次" :value="15" />
                    <el-option label="每 30 分钟一次（推荐）" :value="30" />
                    <el-option label="每 60 分钟一次" :value="60" />
                    <el-option label="每 120 分钟一次" :value="120" />
                  </el-select>
                </div>
                <div class="refresh-control-item">
                  <span class="rc-label">每次核验条数</span>
                  <el-select v-model="autoCycleConfig.batchSize" size="small" style="width: 100%;" :disabled="!autoCycleExtConnected">
                    <el-option label="1 岗 / 次（最隐蔽）" :value="1" />
                    <el-option label="2 岗 / 次" :value="2" />
                    <el-option label="3 岗 / 次（推荐）" :value="3" />
                    <el-option label="5 岗 / 次" :value="5" />
                  </el-select>
                </div>
                <div class="refresh-control-item">
                  <span class="rc-label">循环周期</span>
                  <el-select v-model="autoCycleConfig.cycleDays" size="small" style="width: 100%;" :disabled="!autoCycleExtConnected">
                    <el-option label="7 天一轮" :value="7" />
                    <el-option label="14 天一轮" :value="14" />
                    <el-option label="30 天一轮" :value="30" />
                  </el-select>
                </div>
                <div class="refresh-control-item">
                  <span class="rc-label">允许运行时段</span>
                  <div class="hour-range-row">
                    <el-select v-model="autoCycleConfig.activeStartHour" size="small" style="width: 46%;" :disabled="!autoCycleExtConnected">
                      <el-option v-for="h in 24" :key="'s' + (h - 1)" :label="`${h - 1}:00`" :value="h - 1" />
                    </el-select>
                    <span>~</span>
                    <el-select v-model="autoCycleConfig.activeEndHour" size="small" style="width: 46%;" :disabled="!autoCycleExtConnected">
                      <el-option v-for="h in 24" :key="'e' + (h - 1)" :label="`${h - 1}:59`" :value="h - 1" />
                    </el-select>
                  </div>
                </div>
              </div>

              <div class="auto-cycle-actions">
                <el-button type="primary" size="small" :loading="autoCycleSaving" :disabled="!autoCycleExtConnected" @click="saveAutoCycleConfig">
                  💾 保存配置并生效
                </el-button>
                <el-button type="success" plain size="small" :loading="autoCycleRunningNow" :disabled="!autoCycleExtConnected" @click="triggerAutoCycleRunNow">
                  ▶ 立即试跑一次
                </el-button>
                <el-button size="small" plain :disabled="!autoCycleExtConnected" @click="fetchAutoCycleState">
                  🔄 刷新状态
                </el-button>
              </div>

              <!-- 单平台风控熔断状态 -->
              <div v-if="pausedPlatformEntries.length > 0" class="paused-platforms-box">
                <div class="pp-title">🚨 以下平台因风控已熔断暂停（不影响其他平台）：</div>
                <div v-for="[plat, info] in pausedPlatformEntries" :key="plat" class="paused-platform-item">
                  <div>
                    <strong>{{ plat }}</strong>
                    <span class="pp-reason"> — {{ info.reason || '检测到验证码/风控' }}</span>
                  </div>
                  <el-button size="small" type="warning" plain @click="resumeAutoCyclePlatform(plat)">
                    恢复该平台
                  </el-button>
                </div>
              </div>

              <!-- 后台运行状态摘要 -->
              <div class="auto-cycle-status-box">
                <div class="acs-row">
                  <span>最近运行状态：</span>
                  <strong>{{ autoCycleState.lastMessage || '尚未启动' }}</strong>
                </div>
                <div class="acs-row">
                  <span>上次执行时间：</span>
                  <span>{{ autoCycleState.lastRunAt ? formatCycleDateTime(autoCycleState.lastRunAt) : '无记录' }}</span>
                  <span v-if="autoCycleState.lastPlatform" style="margin-left: 10px;">（平台：{{ autoCycleState.lastPlatform }}）</span>
                </div>
                <div class="acs-row">
                  <span>今日扩展统计：</span>
                  <el-tag size="small" type="info">定时触发 {{ autoCycleState.todayTriggered || 0 }}</el-tag>
                  <el-tag size="small" type="success" style="margin-left: 6px;">回传在招 {{ autoCycleState.todayActive || 0 }}</el-tag>
                  <el-tag size="small" type="danger" style="margin-left: 6px;">发现下架 {{ autoCycleState.todayExpired || 0 }}</el-tag>
                </div>
              </div>
            </div>
          </el-tab-pane>
        </el-tabs>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <el-button :disabled="refreshRunning" @click="refreshModalVisible = false">关闭</el-button>
          <template v-if="refreshModalTab === 'manual'">
            <el-button plain :disabled="refreshRunning || refreshQueueLoading" @click="fetchRefreshQueue">
              刷新进度
            </el-button>
            <el-button
              v-if="!refreshRunning"
              type="primary"
              :disabled="refreshQueueJobs.length === 0 || refreshQueueLoading"
              @click="startBatchRefreshQueue"
            >
              🚀 开始循环更新 ({{ refreshRunMode === 'continuous' ? '持续模式' : `限量 ${refreshRunMode} 岗` }})
            </el-button>
            <el-button v-else type="danger" @click="stopBatchRefreshQueue">
              ⏹ 停止更新
            </el-button>
          </template>
        </div>
      </template>
    </el-dialog>

    <!-- 侧边抽屉：职位详情 -->
    <JobDetailDrawer ref="jobDetailDrawerRef" @status-changed="handleJobStatusChange" />
  </div>
</template>

<script setup>
import { shallowRef, triggerRef, ref, computed, onMounted, onUnmounted, watch, inject } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { JobStatus } from '~/utils/enums'
import { Star, Eye, Ban, ThumbsDown, Trash2, Calendar, Bot, ExternalLink, Loader2, Copy, UserCheck, Sparkles, SlidersHorizontal, RefreshCw } from 'lucide-vue-next'
import { 
  getJobTimeDiagnosis, 
  getJobTimeline, 
  formatDisplayDate, 
  formatTimeAgo, 
  getJobPublishDate, 
  getJobUpdateDate 
} from '~/utils/jobTimeUtils'

const jobList = shallowRef([])
const loading = ref(false)
const analyzingIds = ref([])
const batchAnalyzing = ref(false)
const batchCancelled = ref(false)
const batchOpening = ref(false)
const batchOpenCancelled = ref(false)

// 全量循环保鲜更新控制台状态（方案 B 手动循环为主 + 方案 A 后台定时为辅）
const refreshModalVisible = ref(false)
const refreshModalTab = ref('manual')
const refreshPlatform = ref('Boss直聘')
const refreshCycleDays = ref(7)
const refreshRunMode = ref('continuous')
const refreshSpeedPreset = ref('safe')
const refreshQueueLoading = ref(false)
const refreshQueueJobs = ref([])
const refreshStats = ref({
  totalActive: 0,
  neverChecked: 0,
  checkedInCycle: 0,
  remainingInCycle: 0,
  checkedToday: 0,
  expiredToday: 0,
  totalPending: 0
})
const refreshRunning = ref(false)
const refreshCancelled = ref(false)
const refreshRiskPaused = ref(false)
const refreshRiskMessage = ref('')
const refreshDoneCount = ref(0)
const refreshLiveActiveCount = ref(0)
const refreshLiveExpiredCount = ref(0)
const refreshCurrentJobLabel = ref('')

const cycleCompletionPercent = computed(() => {
  const total = refreshStats.value.totalActive || 0
  if (total <= 0) return 100
  const checked = refreshStats.value.checkedInCycle || 0
  return Math.min(100, Math.round((checked / total) * 100))
})

const refreshRunTargetCount = computed(() => {
  if (refreshRunMode.value === 'continuous') return 0
  return parseInt(refreshRunMode.value, 10) || 20
})

const formatLastCheckedLabel = (ts) => {
  if (!ts) return '从未核验'
  const diffMs = Date.now() - new Date(ts).getTime()
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000))
  if (days <= 0) return '今日已核验'
  return `${days}天前核验`
}

const formatCycleDateTime = (ts) => {
  if (!ts) return '-'
  try {
    const d = new Date(ts)
    const pad = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  } catch {
    return String(ts)
  }
}

const getSpeedRangeMs = (preset) => {
  if (preset === 'normal') return [2500, 4500]
  if (preset === 'conservative') return [6000, 10000]
  return [4000, 7000]
}

const sleepInterruptible = async (totalMs) => {
  const step = 250
  let elapsed = 0
  while (elapsed < totalMs) {
    if (refreshCancelled.value || refreshRiskPaused.value) return
    const wait = Math.min(step, totalMs - elapsed)
    await new Promise((resolve) => setTimeout(resolve, wait))
    elapsed += wait
  }
}

const fetchRefreshQueueBatch = async ({ limit = 20, excludeJobIds = [] } = {}) => {
  const params = {
    platform: refreshPlatform.value,
    cycleDays: refreshCycleDays.value,
    limit
  }
  if (excludeJobIds.length > 0) {
    params.excludeJobIds = excludeJobIds.slice(-200).join(',')
  }
  const res = await $fetch('/api/jobs/refresh-queue', { params })
  if (res?.success && res.data) {
    refreshStats.value = {
      totalActive: res.data.totalActive || 0,
      neverChecked: res.data.neverChecked || 0,
      checkedInCycle: res.data.checkedInCycle || 0,
      remainingInCycle: res.data.remainingInCycle || 0,
      checkedToday: res.data.checkedToday || 0,
      expiredToday: res.data.expiredToday || 0,
      totalPending: res.data.totalPending || 0
    }
    refreshQueueJobs.value = res.data.jobs || []
    return res.data
  }
  return null
}

const fetchRefreshQueue = async () => {
  refreshQueueLoading.value = true
  try {
    await fetchRefreshQueueBatch({ limit: 20 })
  } catch (e) {
    console.error('Failed to fetch refresh queue:', e)
    ElMessage.error('获取待更新队列失败')
  } finally {
    refreshQueueLoading.value = false
  }
}

// 后台定时自动循环状态（方案 A，通过扩展桥接控制）
const autoCycleLoading = ref(false)
const autoCycleSaving = ref(false)
const autoCycleRunningNow = ref(false)
const autoCycleExtConnected = ref(true)
const autoCycleConfig = ref({
  enabled: false,
  platforms: ['Boss直聘', '猎聘', '智联', '51job'],
  intervalMinutes: 30,
  batchSize: 3,
  cycleDays: 7,
  activeStartHour: 9,
  activeEndHour: 22,
  pausedPlatforms: {}
})
const autoCycleState = ref({
  todayTriggered: 0,
  todayActive: 0,
  todayExpired: 0,
  lastRunAt: null,
  lastPlatform: '',
  lastMessage: '尚未启动'
})

const pausedPlatformEntries = computed(() => {
  return Object.entries(autoCycleConfig.value.pausedPlatforms || {})
})

const callAutoCycleBridge = (action, payload = {}) => {
  return new Promise((resolve) => {
    const requestId = `ac_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      window.removeEventListener('message', onAck)
      resolve(result)
    }
    const onAck = (event) => {
      if (event.source !== window || event.origin !== window.location.origin) return
      const data = event.data
      if (data && data.action === 'AUTO_CYCLE_BRIDGE_ACK' && data.requestId === requestId) {
        finish(data)
      }
    }
    const timer = setTimeout(() => {
      finish({ success: false, timeout: true, error: '扩展未响应' })
    }, 1800)
    window.addEventListener('message', onAck)
    window.postMessage({ action, requestId, payload }, window.location.origin)
  })
}

const applyAutoCycleSnapshot = (resp) => {
  if (resp?.config) {
    autoCycleConfig.value = {
      ...autoCycleConfig.value,
      ...resp.config,
      platforms: Array.isArray(resp.config.platforms) ? resp.config.platforms : autoCycleConfig.value.platforms,
      pausedPlatforms: resp.config.pausedPlatforms && typeof resp.config.pausedPlatforms === 'object' ? resp.config.pausedPlatforms : {}
    }
  }
  if (resp?.state) {
    autoCycleState.value = {
      ...autoCycleState.value,
      ...resp.state
    }
  }
}

const fetchAutoCycleState = async () => {
  autoCycleLoading.value = true
  try {
    const resp = await callAutoCycleBridge('AUTO_CYCLE_GET_STATE')
    if (resp && resp.success) {
      autoCycleExtConnected.value = true
      applyAutoCycleSnapshot(resp)
    } else {
      autoCycleExtConnected.value = false
    }
  } finally {
    autoCycleLoading.value = false
  }
}

const saveAutoCycleConfig = async () => {
  if (autoCycleConfig.value.enabled && (!autoCycleConfig.value.platforms || autoCycleConfig.value.platforms.length === 0)) {
    ElMessage.warning('请至少勾选一个参与轮转的平台')
    return
  }
  autoCycleSaving.value = true
  try {
    const resp = await callAutoCycleBridge('AUTO_CYCLE_UPDATE_CONFIG', {
      enabled: !!autoCycleConfig.value.enabled,
      platforms: [...autoCycleConfig.value.platforms],
      intervalMinutes: Number(autoCycleConfig.value.intervalMinutes) || 30,
      batchSize: Number(autoCycleConfig.value.batchSize) || 3,
      cycleDays: Number(autoCycleConfig.value.cycleDays) || 7,
      activeStartHour: Number(autoCycleConfig.value.activeStartHour),
      activeEndHour: Number(autoCycleConfig.value.activeEndHour)
    })
    if (resp && resp.success) {
      autoCycleExtConnected.value = true
      applyAutoCycleSnapshot(resp)
      ElMessage.success(autoCycleConfig.value.enabled ? '已保存并开启后台定时全量循环' : '已保存配置（后台定时循环处于关闭状态）')
    } else {
      autoCycleExtConnected.value = false
      ElMessage.error(resp?.error || '保存失败：未检测到扩展后台响应')
    }
  } finally {
    autoCycleSaving.value = false
  }
}

const triggerAutoCycleRunNow = async () => {
  autoCycleRunningNow.value = true
  try {
    const resp = await callAutoCycleBridge('AUTO_CYCLE_RUN_NOW')
    if (resp && resp.success) {
      autoCycleExtConnected.value = true
      applyAutoCycleSnapshot(resp)
      if (resp.skipped === 'busy') {
        ElMessage.info('后台定时任务正在执行中，请稍候')
      } else if ((resp.triggered || 0) > 0) {
        ElMessage.success(`已触发 ${resp.platform || ''} ${resp.triggered} 岗静默核验`)
      } else {
        ElMessage.info(resp.state?.lastMessage || '本次无需触发新岗位')
      }
    } else {
      ElMessage.error(resp?.error || '试跑失败：请先重载扩展并刷新本页')
    }
  } finally {
    autoCycleRunningNow.value = false
  }
}

const resumeAutoCyclePlatform = async (platform) => {
  const resp = await callAutoCycleBridge('AUTO_CYCLE_RESUME_PLATFORM', { platform })
  if (resp && resp.success) {
    applyAutoCycleSnapshot(resp)
    ElMessage.success(`已解除【${platform}】风控暂停状态`)
  } else {
    ElMessage.error(resp?.error || '恢复失败')
  }
}

const handleRefreshTabChange = (tabName) => {
  if (tabName === 'auto') {
    fetchAutoCycleState()
  } else {
    fetchRefreshQueue()
  }
}

const openRefreshQueueModal = () => {
  if (!refreshRunning.value) {
    refreshDoneCount.value = 0
    refreshLiveActiveCount.value = 0
    refreshLiveExpiredCount.value = 0
    refreshCurrentJobLabel.value = ''
    refreshRiskPaused.value = false
    refreshRiskMessage.value = ''
  }
  refreshModalVisible.value = true
  fetchRefreshQueue()
  if (refreshModalTab.value === 'auto') {
    fetchAutoCycleState()
  }
}

const handleExtensionWindowEvent = (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return
  const data = event.data
  if (!data || data.action !== 'JOB_SCRAPER_EVENT') return

  const { eventType, payload } = data
  if (eventType === 'JOB_DETAIL_SYNCED') {
    if (payload && payload.serverSynced && (refreshRunning.value || refreshModalVisible.value)) {
      if (payload.isExpired) {
        refreshLiveExpiredCount.value++
      } else {
        refreshLiveActiveCount.value++
      }
    }
  } else if (eventType === 'JOB_DETAIL_RISK_ALERT') {
    const plat = payload?.platform || '未知平台'
    const reason = payload?.reason || '触发验证码/风控限制'
    autoCycleConfig.value.pausedPlatforms = {
      ...(autoCycleConfig.value.pausedPlatforms || {}),
      [plat]: { reason, pausedAt: new Date().toISOString() }
    }
    const affectsCurrentRun = refreshRunning.value && (refreshPlatform.value === 'all' || refreshPlatform.value === plat)
    if (affectsCurrentRun) {
      refreshCancelled.value = true
      refreshRiskPaused.value = true
      refreshRiskMessage.value = `${plat}：${reason}`
      ElMessage.error(`🚨 ${plat} 触发风控（${reason}），已自动暂停循环更新！`)
    }
    if (batchOpening.value) {
      batchOpenCancelled.value = true
      ElMessage.error(`🚨 ${plat} 触发风控（${reason}），已自动停止批量打开网页！`)
    }
  } else if (eventType === 'AUTO_CYCLE_STATE_CHANGED') {
    applyAutoCycleSnapshot(payload)
  }
}

const resolveJobOriginalUrl = (job) => {
  const direct = (job?.normalizedData?.jobUrl || job?.jobUrl || '').trim()
  if (direct) return direct
  if (job?.platform === 'Boss直聘' && job?.jobId) {
    return `https://www.zhipin.com/job_detail/${job.jobId}.html`
  }
  return ''
}

// 优先通过扩展后台静默打开标签页（带 ACK 确认）；若扩展未连接或刚重载失效则自动降级 window.open
const openJobUrlWithBridge = async (originalUrl, closeDelay) => {
  if (!originalUrl) {
    return { opened: false, noUrl: true }
  }
  const separator = originalUrl.includes('?') ? '&' : '?'
  const autoCloseUrl = `${originalUrl}${separator}auto_close=1&close_delay=${closeDelay}`
  const requestId = `open_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

  const bridgeResult = await new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      window.removeEventListener('message', onAck)
      resolve(result)
    }

    const onAck = (event) => {
      if (event.source !== window || event.origin !== window.location.origin) return
      const data = event.data
      if (data && data.action === 'OPEN_BACKGROUND_TAB_ACK' && data.requestId === requestId) {
        finish({
          ack: true,
          success: !!data.success,
          invalidated: !!data.invalidated,
          error: data.error || ''
        })
      }
    }

    const timer = setTimeout(() => {
      finish({ ack: false, success: false, timeout: true, error: 'extension_timeout' })
    }, 900)

    window.addEventListener('message', onAck)
    window.postMessage(
      {
        action: 'OPEN_BACKGROUND_TAB',
        requestId,
        url: autoCloseUrl,
        closeDelay
      },
      window.location.origin
    )
  })

  if (bridgeResult.success) {
    return { opened: true, mode: 'extension' }
  }

  // 扩展未响应或上下文失效时，降级使用浏览器新标签页打开（URL 含 auto_close 参数，详情页脚本仍可自动抓取并关闭）
  try {
    const popupWin = window.open(autoCloseUrl, '_blank')
    if (popupWin) {
      return {
        opened: true,
        mode: 'window_open',
        invalidated: bridgeResult.invalidated,
        extensionError: bridgeResult.error
      }
    }
    return {
      opened: false,
      blocked: true,
      invalidated: bridgeResult.invalidated,
      extensionError: bridgeResult.error
    }
  } catch (e) {
    return {
      opened: false,
      blocked: true,
      invalidated: bridgeResult.invalidated,
      extensionError: e?.message || bridgeResult.error
    }
  }
}

const startBatchRefreshQueue = async () => {
  if (refreshQueueJobs.value.length === 0) return
  refreshRunning.value = true
  refreshCancelled.value = false
  refreshRiskPaused.value = false
  refreshRiskMessage.value = ''
  refreshDoneCount.value = 0
  refreshLiveActiveCount.value = 0
  refreshLiveExpiredCount.value = 0

  const isContinuous = refreshRunMode.value === 'continuous'
  const maxTarget = isContinuous ? Infinity : (parseInt(refreshRunMode.value, 10) || 20)
  const sessionTriggeredJobIds = new Set()
  let fallbackNotified = false
  let blockedAbort = false
  let cycleExhausted = false

  try {
    let currentBatch = [...refreshQueueJobs.value]

    while (!refreshCancelled.value && !refreshRiskPaused.value && refreshDoneCount.value < maxTarget) {
      if (currentBatch.length === 0) {
        const remainingNeed = isContinuous ? 20 : Math.min(20, maxTarget - refreshDoneCount.value)
        const nextData = await fetchRefreshQueueBatch({
          limit: remainingNeed,
          excludeJobIds: Array.from(sessionTriggeredJobIds)
        })
        currentBatch = nextData?.jobs || []
        if (currentBatch.length === 0) {
          cycleExhausted = true
          break
        }
      }

      for (const job of currentBatch) {
        if (refreshCancelled.value || refreshRiskPaused.value || refreshDoneCount.value >= maxTarget) break
        if (job.jobId && sessionTriggeredJobIds.has(job.jobId)) continue

        refreshCurrentJobLabel.value = `[${job.platform}] ${job.companyName} - ${job.title}`
        const originalUrl = resolveJobOriginalUrl(job)
        if (job.jobId) sessionTriggeredJobIds.add(job.jobId)

        if (originalUrl) {
          const closeDelay = Math.floor(Math.random() * (4500 - 2500 + 1)) + 2500
          const res = await openJobUrlWithBridge(originalUrl, closeDelay)
          if (!res.opened) {
            blockedAbort = true
            ElMessage.error(
              res.invalidated
                ? '检测到扩展刚刚重载，请先刷新本页 (F5) 后再试！'
                : '未能打开详情页：扩展未响应且浏览器拦截了弹窗，请刷新本页并确认已启用扩展。'
            )
            break
          }
          if (res.mode === 'window_open' && !fallbackNotified) {
            fallbackNotified = true
            ElMessage.warning(
              res.invalidated
                ? '检测到扩展刚重载，当前已降级为新标签页打开（刷新本页后可恢复后台静默打开）'
                : '未检测到扩展后台响应，已自动降级为浏览器新标签页打开'
            )
          }
          refreshDoneCount.value++
        }

        if (!refreshCancelled.value && !refreshRiskPaused.value && refreshDoneCount.value < maxTarget) {
          const [minMs, maxMs] = getSpeedRangeMs(refreshSpeedPreset.value)
          const waitMs = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs
          await sleepInterruptible(waitMs)
        }
      }

      if (blockedAbort) break
      currentBatch = []
    }
  } finally {
    refreshRunning.value = false
  }

  if (blockedAbort) {
    return
  }
  if (refreshRiskPaused.value) {
    // 风控弹窗已在事件回调中提示
  } else if (refreshCancelled.value) {
    ElMessage.info(`已手动停止更新，本次共触发 ${refreshDoneCount.value} 个岗位（下次可从断点继续）`)
  } else if (cycleExhausted) {
    ElMessage.success(`🎉 本轮待核验队列已全部跑完！本次共触发 ${refreshDoneCount.value} 个岗位`)
  } else {
    ElMessage.success(`本次限量 ${refreshDoneCount.value} 个岗位已全部触发更新`)
  }

  setTimeout(() => {
    fetchRefreshQueue()
    fetchJobs(false)
  }, 2500)
}

const stopBatchRefreshQueue = () => {
  refreshCancelled.value = true
  ElMessage.warning('正在停止循环更新，已完成当前条后立即停下...')
}

const route = useRoute()
const openCopilot = inject('openCopilot', null)

const handleAgentInspection = () => {
  if (openCopilot) {
    openCopilot('请启动一次本地职位的智能巡检，过滤掉黑名单和僵尸岗，推荐当前最匹配的前 5 个职位。')
  } else {
    ElMessage.info('智能管家就绪中...')
  }
}

watch(
  () => route.query.openJobId,
  async (newJobId) => {
    if (!newJobId) return
    try {
      const res = await $fetch(`/api/jobs/${newJobId}`)
      if (res?.success && res?.data && jobDetailDrawerRef.value) {
        jobDetailDrawerRef.value.open(res.data)
      } else {
        const found = jobList.value.find(j => j.id === newJobId)
        if (found && jobDetailDrawerRef.value) {
          jobDetailDrawerRef.value.open(found)
        }
      }
    } catch {
      const found = jobList.value.find(j => j.id === newJobId)
      if (found && jobDetailDrawerRef.value) {
        jobDetailDrawerRef.value.open(found)
      }
    }
  },
  { immediate: true }
)

// 批量选择与操作状态
const selectedJobIds = ref([])
const batchFavoriting = ref(false)
const batchDeleting = ref(false)
const isBatchUnsuitable = ref(false)

const isAllSelected = computed(() => {
  return jobList.value.length > 0 && selectedJobIds.value.length === jobList.value.length
})

const isIndeterminate = computed(() => {
  return selectedJobIds.value.length > 0 && selectedJobIds.value.length < jobList.value.length
})

const handleSelectAll = (val) => {
  if (val) {
    selectedJobIds.value = jobList.value.map(j => j.id)
  } else {
    selectedJobIds.value = []
  }
}

const handleJobCheckChange = (jobId, val) => {
  if (val) {
    if (!selectedJobIds.value.includes(jobId)) {
      selectedJobIds.value = [...selectedJobIds.value, jobId]
    }
  } else {
    selectedJobIds.value = selectedJobIds.value.filter(id => id !== jobId)
  }
}

const clearSelection = () => {
  selectedJobIds.value = []
}

const page = ref(1)
const pageSize = ref(20)
const hasMore = ref(true)
const total = ref(0)

// 极简 Tab 分层状态（仅展示有效职位和全部职位）
const viewTabs = [
  {
    key: 'active',
    label: '🔥 有效职位',
    desc: '全部未失效、未隐藏的常规有效岗位（自动排除黑名单）'
  },
  {
    key: 'all',
    label: '📦 全部职位',
    desc: '包含有效、已失效、已隐藏及历史归档的全部职位数据'
  }
]
const activeViewTab = ref('active')
const showAdvancedFilters = ref(false)
const tabCounts = ref({})
const currentViewTabInfo = computed(() => viewTabs.find(t => t.key === activeViewTab.value) || viewTabs[0])

const statusFilter = ref(JobStatus.NORMAL)
const filterFavoritesOnly = ref(false)
const filterShowHidden = ref(false)
const filterShowBlacklisted = ref(false)
const filterMissingDetail = ref(false)
const headhunterFilter = ref('all')
const hrActiveFilter = ref('all')
const minAiScoreFilter = ref(0)

const platformFilter = ref('all')
const cityFilter = ref('all')
const educationFilter = ref('all')
const keywordFilter = ref('')
const aiDiagnosisFilter = ref('all')
const salaryFilter = ref('all')
const lifecycleFilter = ref('all')
const sortBy = ref('updatedAt')

const activeAdvancedFilterCount = computed(() => {
  let count = 0
  if (platformFilter.value !== 'all') count++
  if (cityFilter.value !== 'all') count++
  if (educationFilter.value !== 'all') count++
  if (salaryFilter.value !== 'all') count++
  if (headhunterFilter.value !== 'all') count++
  if (hrActiveFilter.value !== 'all') count++
  if (aiDiagnosisFilter.value !== 'all') count++
  if (lifecycleFilter.value !== 'all') count++
  if (filterShowBlacklisted.value) count++
  if (filterMissingDetail.value) count++
  if (minAiScoreFilter.value !== 0) count++
  return count
})

const switchViewTab = (tabKey) => {
  activeViewTab.value = tabKey
  fetchJobs(false)
}

const resetAdvancedFilters = () => {
  platformFilter.value = 'all'
  cityFilter.value = 'all'
  educationFilter.value = 'all'
  salaryFilter.value = 'all'
  headhunterFilter.value = 'all'
  hrActiveFilter.value = 'all'
  aiDiagnosisFilter.value = 'all'
  lifecycleFilter.value = 'all'
  filterShowBlacklisted.value = false
  filterMissingDetail.value = false
  minAiScoreFilter.value = 0
  sortBy.value = 'updatedAt'
  fetchJobs(false)
}

const jobDetailDrawerRef = ref(null)

const loadMoreTrigger = ref(null)
let observer = null

// 统一由 utils/jobTimeUtils 提供的专业时效与生命周期诊断
const getJobDiagnosis = (job) => getJobTimeDiagnosis(job)
const getTimeline = (job) => getJobTimeline(job)
const getPublishDate = (job) => getJobPublishDate(job)
const getUpdateDate = (job) => getJobUpdateDate(job)

const fetchJobs = async (isLoadMore = false) => {
  if (!isLoadMore) {
    page.value = 1
    hasMore.value = true
    selectedJobIds.value = []
  }
  
  if (!hasMore.value) return

  loading.value = true
  try {
    const params = new URLSearchParams({
      page: page.value,
      pageSize: pageSize.value,
      viewTab: activeViewTab.value,
      includeTabCounts: isLoadMore ? 'false' : 'true',
      status: statusFilter.value,
      filterFavoritesOnly: filterFavoritesOnly.value,
      filterShowHidden: filterShowHidden.value,
      filterShowBlacklisted: filterShowBlacklisted.value,
      filterMissingDetail: filterMissingDetail.value,
      headhunterFilter: headhunterFilter.value,
      hrActiveFilter: hrActiveFilter.value,
      minAiScore: minAiScoreFilter.value,
      platform: platformFilter.value,
      city: cityFilter.value,
      education: educationFilter.value,
      keyword: keywordFilter.value,
      aiDiagnosisFilter: aiDiagnosisFilter.value,
      salaryFilter: salaryFilter.value,
      lifecycleFilter: lifecycleFilter.value,
      sortBy: sortBy.value,
    })
    const res = await $fetch(`/api/jobs?${params.toString()}`)
    if (res && res.success && Array.isArray(res.data)) {
      if (res.tabCounts) {
        tabCounts.value = res.tabCounts
      }
      if (isLoadMore) {
        const existingIds = new Set(jobList.value.map(j => j.id || j.jobId))
        const newItems = res.data.filter(j => !existingIds.has(j.id || j.jobId))
        jobList.value = [...jobList.value, ...newItems]
      } else {
        jobList.value = res.data
      }
      hasMore.value = res.hasMore
      total.value = res.total || 0
    } else {
      if (!isLoadMore) jobList.value = []
      hasMore.value = false
    }
  } catch (error) {
    console.error('Failed to fetch jobs:', error)
    if (!isLoadMore) jobList.value = []
  } finally {
    loading.value = false
  }
}

// 统一的并发安全翻页调度器，允许多个批处理任务或滚动监听共享同一次翻页请求，杜绝跳页和竞态
let nextPagePromise = null
const loadNextPage = async () => {
  if (!hasMore.value) return false
  if (nextPagePromise) {
    return await nextPagePromise
  }
  nextPagePromise = (async () => {
    try {
      page.value++
      await fetchJobs(true)
      return hasMore.value
    } catch (e) {
      console.error('加载下一页失败', e)
      return false
    } finally {
      nextPagePromise = null
    }
  })()
  return await nextPagePromise
}

const loadMore = () => {
  if (loading.value || !hasMore.value) return
  loadNextPage()
}

const viewDetails = (row) => {
  if (jobDetailDrawerRef.value) {
    jobDetailDrawerRef.value.open(row)
  }
}

const handleDeleteJob = async (job) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除职位 "${job.jobName}" 吗？此操作将彻底删除数据，不可恢复。`,
      '物理删除确认',
      {
        confirmButtonText: '确定删除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger'
      }
    )
    
    const res = await $fetch(`/api/jobs/${job.id}`, {
      method: 'DELETE'
    })
    
    if (res && res.success) {
      ElMessage.success('删除成功')
      jobList.value = jobList.value.filter(item => item.id !== job.id)
    } else {
      ElMessage.error(res?.error || res?.message || '删除失败')
    }
  } catch (e) {
    if (e !== 'cancel') {
      console.error(e)
      ElMessage.error('删除操作出错')
    }
  }
}

const handleBatchAiDiagnosis = async () => {
  if (batchAnalyzing.value) return
  
  // 1. 检查是否处于“勾选特定职位”模式
  const isSelectedMode = selectedJobIds.value.length > 0
  
  if (isSelectedMode) {
    const selectedPendingJobs = jobList.value.filter(
      job => (selectedJobIds.value.includes(job.id) || selectedJobIds.value.includes(job.jobId)) && 
      (!job.aiResult || job.aiResult.score === null || job.aiResult.score === undefined)
    )
    
    if (selectedPendingJobs.length === 0) {
      ElMessage.info('所选职位均已完成诊断！')
      return
    }

    try {
      await ElMessageBox.confirm(
        `准备开始批量诊断选中的 ${selectedPendingJobs.length} 个未诊断职位。支持并发处理（并发数: 5）。是否开始？`,
        '批量 AI 诊断（选定职位）',
        {
          confirmButtonText: '开始诊断',
          cancelButtonText: '取消',
          type: 'info',
        }
      )
    } catch {
      return
    }

    batchAnalyzing.value = true
    batchCancelled.value = false
    let successCount = 0
    let failCount = 0
    const maxConcurrent = 5
    const failedJobIds = new Set()

    const processJob = async (job) => {
      if (batchCancelled.value) return
      analyzingIds.value.push(job.jobId)
      try {
        const res = await $fetch('/api/jobs/analyze', {
          method: 'POST',
          body: { jobId: job.jobId }
        })
        if (res && res.success && res.data) {
          job.aiResult = res.data
          triggerRef(jobList)
          successCount++
        } else {
          failedJobIds.add(job.jobId)
          failCount++
        }
      } catch (e) {
        console.error(e)
        failedJobIds.add(job.jobId)
        failCount++
      } finally {
        const index = analyzingIds.value.indexOf(job.jobId)
        if (index > -1) analyzingIds.value.splice(index, 1)
      }
      await new Promise(resolve => setTimeout(resolve, 500))
    }

    let activePromises = []
    const queue = [...selectedPendingJobs]

    while (!batchCancelled.value && (queue.length > 0 || activePromises.length > 0)) {
      while (activePromises.length < maxConcurrent && queue.length > 0) {
        const job = queue.shift()
        const p = processJob(job).finally(() => {
          activePromises = activePromises.filter(item => item !== p)
        })
        activePromises.push(p)
      }
      if (activePromises.length > 0) {
        await Promise.race(activePromises)
      }
    }

    batchAnalyzing.value = false
    selectedJobIds.value = []
    if (batchCancelled.value) {
      ElMessage.info(`批量诊断已取消。本次成功: ${successCount}，失败: ${failCount}。`)
    } else if (failCount === 0) {
      ElMessage.success(`选中的 ${successCount} 个职位已全部诊断完成！`)
    } else {
      ElMessage.warning(`选中职位诊断结束。成功: ${successCount}，失败: ${failCount}。`)
    }
    return
  }

  // 2. 全列表持续批量诊断模式（当前筛选视图下）
  const pendingJobs = jobList.value.filter(job => !job.aiResult || job.aiResult.score === null || job.aiResult.score === undefined)
  if (pendingJobs.length === 0 && !hasMore.value) {
    ElMessage.info('当前筛选视图下的所有职位都已诊断完毕！')
    return
  }

  try {
    await ElMessageBox.confirm(
      `准备开始持续批量诊断当前筛选视图下的所有未诊断职位。程序会自动向后拉取未诊断数据并并发处理（并发数: 5）。是否开始？（随时可点击右上角取消）`,
      '持续批量 AI 诊断',
      {
        confirmButtonText: '开始诊断',
        cancelButtonText: '取消',
        type: 'info',
      }
    )
  } catch {
    return
  }

  batchAnalyzing.value = true
  batchCancelled.value = false
  let successCount = 0
  let failCount = 0
  const maxConcurrent = 5
  const failedJobIds = new Set()

  // 并发任务调度函数
  const processJob = async (job) => {
    if (batchCancelled.value) return
    analyzingIds.value.push(job.jobId)
    try {
      const res = await $fetch('/api/jobs/analyze', {
        method: 'POST',
        body: { jobId: job.jobId }
      })
      if (res && res.success && res.data) {
        job.aiResult = res.data
        successCount++
      } else {
        failedJobIds.add(job.jobId)
        failCount++
      }
    } catch (e) {
      console.error(e)
      failedJobIds.add(job.jobId)
      failCount++
    } finally {
      const index = analyzingIds.value.indexOf(job.jobId)
      if (index > -1) analyzingIds.value.splice(index, 1)
    }
    // 加入短暂停顿，防止接口过载
    await new Promise(resolve => setTimeout(resolve, 500))
  }

  // 辅助函数：安全拉取下一批待诊断数据（解决未诊断筛选下的分页偏移与跳页早退缺陷）
  const fetchNextPendingBatch = async () => {
    try {
      if (aiDiagnosisFilter.value === 'undiagnosed') {
        // 当处于“未诊断”筛选下时，由于刚刚诊断成功的职位在数据库中已成为“已诊断”，
        // 服务端的未诊断队列会自动向前位移。因此下一批未诊断职位始终位于 page = 1。
        // 若递增 page，会导致跳过前页职位并因 (page*pageSize) >= total 提前早退！
        const params = new URLSearchParams({
          page: '1',
          pageSize: String(pageSize.value),
          viewTab: activeViewTab.value,
          status: statusFilter.value,
          filterFavoritesOnly: String(filterFavoritesOnly.value),
          filterShowHidden: String(filterShowHidden.value),
          filterShowBlacklisted: String(filterShowBlacklisted.value),
          filterMissingDetail: String(filterMissingDetail.value),
          headhunterFilter: headhunterFilter.value,
          hrActiveFilter: hrActiveFilter.value,
          minAiScore: String(minAiScoreFilter.value),
          platform: platformFilter.value,
          city: cityFilter.value,
          education: educationFilter.value,
          keyword: keywordFilter.value,
          aiDiagnosisFilter: 'undiagnosed',
          salaryFilter: salaryFilter.value,
          lifecycleFilter: lifecycleFilter.value,
          sortBy: sortBy.value,
        })
        const res = await $fetch(`/api/jobs?${params.toString()}`)
        if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
          const existingIds = new Set(jobList.value.map(j => j.id || j.jobId))
          const newItems = res.data.filter(j => !existingIds.has(j.id || j.jobId))
          if (newItems.length > 0) {
            jobList.value = [...jobList.value, ...newItems]
            total.value = res.total || 0
            hasMore.value = res.total > 0
            return true
          }
        }
        hasMore.value = false
        return false
      } else {
        // 常规全量视图下，已诊断和未诊断混排，正常通过 loadNextPage 向后翻页加载新职位
        if (!hasMore.value) return false
        const hasMoreData = await loadNextPage()
        return !!hasMoreData
      }
    } catch (e) {
      console.error('拉取下一批待诊断职位失败', e)
      return false
    }
  }

  let activePromises = []
  
  while (!batchCancelled.value) {
    // 找出尚未有结果，并且当前不在分析队列、未标记失败的任务
    const jobsToAnalyze = jobList.value.filter(job => 
      (!job.aiResult || job.aiResult.score === null || job.aiResult.score === undefined) && 
      !analyzingIds.value.includes(job.jobId) &&
      !failedJobIds.has(job.jobId)
    )
    
    if (jobsToAnalyze.length > 0) {
      // 填补并发池
      while (activePromises.length < maxConcurrent && jobsToAnalyze.length > 0) {
        const job = jobsToAnalyze.shift()
        const p = processJob(job).finally(() => {
          activePromises = activePromises.filter(item => item !== p)
        })
        activePromises.push(p)
      }
      
      if (activePromises.length > 0) {
        // 等待任意一个任务完成，腾出并发位
        await Promise.race(activePromises)
      }
    } else {
      if (activePromises.length > 0) {
        // 当前页无剩余待分配任务，等待已有并发任务全部完成
        await Promise.all(activePromises)
      } else {
        // 当前加载列表全部诊断完成，尝试拉取下一批
        const hasMoreData = await fetchNextPendingBatch()
        if (!hasMoreData) {
          break
        }
        await new Promise(resolve => setTimeout(resolve, 500))
      }
    }
  }
  
  batchAnalyzing.value = false
  if (batchCancelled.value) {
    ElMessage.info(`批量诊断已取消。本次成功: ${successCount}，失败: ${failCount}。`)
  } else if (failCount === 0) {
    ElMessage.success(`批量诊断全部完成！当前视图下成功诊断 ${successCount} 个职位。`)
  } else {
    ElMessage.warning(`批量诊断结束。成功: ${successCount}，失败: ${failCount}。`)
  }
}

const cancelBatchAiDiagnosis = () => {
  if (!batchAnalyzing.value) return
  batchCancelled.value = true
  ElMessage.warning('正在取消，等待当前任务结束后停止...')
}

const handleBatchOpenUrls = async () => {
  if (batchOpening.value) return
  
  if (jobList.value.length === 0 && !hasMore.value) {
    ElMessage.info('没有职位可打开！')
    return
  }

  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min
  const is51JobPlatform = (plat) => plat === '51job' || plat === '前程无忧'
  const isZhilianPlatform = (plat) => plat === '智联' || plat === '智联招聘'

  // 1. 如果有复选框勾选的职位，优先打开选中的职位
  const hasSelection = selectedJobIds.value.length > 0
  let rhythmDesc = '程序会以随机间隔（约 1.5 ~ 3.5 秒）依次打开网页，各标签页在加载后保留随机时间（约 2 ~ 4.5 秒）自动关闭'
  if (is51JobPlatform(platformFilter.value)) {
    rhythmDesc = '针对 51job 风控策略：仅打开 https://jobs.51job.com/ 开头的链接，每批随机并发打开 2~3 个（间隔 0.9~2.1 秒），页面停留 7~13 秒后关闭，批间冷却 11~22 秒并定期长休眠'
  } else if (isZhilianPlatform(platformFilter.value)) {
    rhythmDesc = '针对智联招聘风控策略：以较慢随机间隔（约 4.5 ~ 9 秒）依次打开网页，各标签页停留更长时间（约 6.5 ~ 12 秒）后自动关闭，并定期阶段休眠'
  }

  const confirmMsg = hasSelection
    ? `准备批量打开已勾选的 ${selectedJobIds.value.length} 个职位原网页。${rhythmDesc}。是否开始？（随时可取消）`
    : `准备开始批量打开原网页。程序会自动向下翻页并打开网页，${rhythmDesc}。是否开始？（随时可点击右上角取消）`

  try {
    await ElMessageBox.confirm(
      confirmMsg,
      '批量打开原网页',
      {
        confirmButtonText: '开始打开',
        cancelButtonText: '取消',
        type: 'warning',
      }
    )
  } catch {
    return
  }

  batchOpening.value = true
  batchOpenCancelled.value = false
  let openCount = 0
  let skippedNoUrlCount = 0
  let skippedNon51JobDomainCount = 0
  let fallbackNotified = false
  let blockedAbort = false
  const processedKeys = new Set()

  // 51job / 智联阶段休眠计数
  let opened51JobSinceRest = 0
  let next51JobRestLimit = randInt(5, 8)
  let openedZhilianSinceRest = 0
  let nextZhilianRestLimit = randInt(6, 10)

  // 可中断等待：防止长冷却期间点击「取消」还要等十几秒
  const sleepInterruptible = async (ms) => {
    let remaining = ms
    while (remaining > 0 && !batchOpenCancelled.value) {
      const chunk = Math.min(remaining, 300)
      await new Promise(resolve => setTimeout(resolve, chunk))
      remaining -= chunk
    }
  }

  // 未抓取详情筛选下，随着已打开职位入库，服务端队列前移，需始终拉取 page=1 去重，防止 page++ 跳页漏开
  const fetchNextBatchForOpen = async () => {
    if (filterMissingDetail.value) {
      const params = new URLSearchParams({
        page: '1',
        pageSize: String(pageSize.value),
        viewTab: activeViewTab.value,
        includeTabCounts: 'false',
        status: statusFilter.value,
        filterFavoritesOnly: String(filterFavoritesOnly.value),
        filterShowHidden: String(filterShowHidden.value),
        filterShowBlacklisted: String(filterShowBlacklisted.value),
        filterMissingDetail: 'true',
        headhunterFilter: headhunterFilter.value,
        hrActiveFilter: hrActiveFilter.value,
        minAiScore: String(minAiScoreFilter.value),
        platform: platformFilter.value,
        city: cityFilter.value,
        education: educationFilter.value,
        keyword: keywordFilter.value,
        aiDiagnosisFilter: aiDiagnosisFilter.value,
        salaryFilter: salaryFilter.value,
        lifecycleFilter: lifecycleFilter.value,
        sortBy: sortBy.value,
      })
      const res = await $fetch(`/api/jobs?${params.toString()}`)
      if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
        const existingIds = new Set(jobList.value.map(j => j.id || j.jobId))
        const newItems = res.data.filter(j => {
          const k = j.id || j.jobId
          return !existingIds.has(k) && !processedKeys.has(k)
        })
        if (newItems.length > 0) {
          jobList.value = [...jobList.value, ...newItems]
          total.value = res.total || 0
          hasMore.value = res.total > 0
          return true
        }
      }
      // 若 page=1 里全是本次已打开但尚未回传完成的职位，退回到常规翻页拉取后续页
      if (hasMore.value) {
        return await loadNextPage()
      }
      return false
    }
    if (!hasMore.value) return false
    return await loadNextPage()
  }

  const openSingleCandidate = async (job, closeDelay) => {
    const cardElement = document.getElementById(`job-card-${job.jobId}`)
    if (cardElement) {
      cardElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }

    const originalUrl = resolveJobOriginalUrl(job)
    if (!originalUrl) {
      skippedNoUrlCount++
      return { skipped: true }
    }

    if (is51JobPlatform(job.platform) && !originalUrl.startsWith('https://jobs.51job.com/')) {
      skippedNon51JobDomainCount++
      return { skipped: true }
    }

    const openRes = await openJobUrlWithBridge(originalUrl, closeDelay)
    if (!openRes.opened) {
      blockedAbort = true
      ElMessage.error(
        openRes.invalidated
          ? '检测到浏览器扩展刚刚重载，请先刷新当前页面 (F5) 后再点击批量打开！'
          : '未能打开详情页面：未检测到扩展后台响应，且浏览器拦截了新标签页弹窗。请确认已启用「统一招聘数据提取助手」并刷新本页，或在地址栏允许本站弹窗。'
      )
      return { aborted: true }
    }

    openCount++
    if (openRes.mode === 'window_open' && !fallbackNotified) {
      fallbackNotified = true
      ElMessage.warning(
        openRes.invalidated
          ? '检测到扩展刚重载，已自动切换为浏览器新标签页打开（刷新本页可恢复后台静默打开）'
          : '未检测到扩展后台静默通道，已自动切换为浏览器新标签页打开'
      )
    }
    return { opened: true }
  }

  while (!batchOpenCancelled.value) {
    const jobsToOpen = jobList.value.filter(job => {
      const key = job.id || job.jobId
      if (processedKeys.has(key)) return false
      if (hasSelection) return selectedJobIds.value.includes(job.id) || selectedJobIds.value.includes(job.jobId)
      return true
    })
    
    if (jobsToOpen.length > 0) {
      const firstJob = jobsToOpen[0]

      // 51job 专属风控节奏：一次性打开 2~3 个（仅限 https://jobs.51job.com/ 开头），停留 7~13 秒再关闭，批间长冷却
      if (is51JobPlatform(firstJob.platform)) {
        const targetBatchSize = randInt(2, 3)
        let batchOpened = 0

        for (const candidate of jobsToOpen) {
          if (batchOpenCancelled.value || batchOpened >= targetBatchSize) break
          if (!is51JobPlatform(candidate.platform)) break

          const key = candidate.id || candidate.jobId
          processedKeys.add(key)

          const closeDelay = randInt(7000, 13000)
          const res = await openSingleCandidate(candidate, closeDelay)
          if (res.aborted) break
          if (res.skipped) continue

          batchOpened++
          opened51JobSinceRest++

          if (batchOpened < targetBatchSize && !batchOpenCancelled.value) {
            await sleepInterruptible(randInt(900, 2100))
          }
        }

        if (blockedAbort || batchOpenCancelled.value) break

        if (batchOpened > 0) {
          if (opened51JobSinceRest >= next51JobRestLimit) {
            opened51JobSinceRest = 0
            next51JobRestLimit = randInt(5, 8)
            const restMs = randInt(25000, 42000)
            ElMessage.info(`51job 防风控阶段休眠 ${Math.round(restMs / 1000)} 秒...`)
            await sleepInterruptible(restMs)
          } else {
            const batchCooldown = batchOpened >= 2 ? randInt(11000, 22000) : randInt(5500, 10500)
            await sleepInterruptible(batchCooldown)
          }
        }
        continue
      }

      // 智联 & 其他平台单条打开逻辑
      const key = firstJob.id || firstJob.jobId
      processedKeys.add(key)

      const isZhilian = isZhilianPlatform(firstJob.platform)
      const closeDelay = isZhilian ? randInt(6500, 12000) : randInt(2000, 4500)
      const res = await openSingleCandidate(firstJob, closeDelay)
      if (res.aborted) break
      if (res.skipped) continue

      if (isZhilian) {
        openedZhilianSinceRest++
        if (openedZhilianSinceRest >= nextZhilianRestLimit) {
          openedZhilianSinceRest = 0
          nextZhilianRestLimit = randInt(6, 10)
          const restMs = randInt(18000, 32000)
          ElMessage.info(`智联招聘防风控阶段休眠 ${Math.round(restMs / 1000)} 秒...`)
          await sleepInterruptible(restMs)
        } else {
          let openInterval = randInt(4500, 9000)
          if (Math.random() < 0.25) {
            openInterval += randInt(2000, 4000)
          }
          await sleepInterruptible(openInterval)
        }
      } else {
        // Boss 直聘 / 猎聘等保持原有节奏：1500ms ~ 3500ms
        await sleepInterruptible(randInt(1500, 3500))
      }
    } else {
      if (hasSelection) {
        break
      }
      if (hasMore.value) {
        try {
          const prevLen = jobList.value.length
          await fetchNextBatchForOpen()
          if (jobList.value.length === prevLen) {
            break
          }
          await sleepInterruptible(500)
        } catch (e) {
          console.error('加载下一页失败', e)
          break
        }
      } else {
        break
      }
    }
  }
  
  batchOpening.value = false
  if (blockedAbort) {
    return
  }
  const skipParts = []
  if (skippedNoUrlCount > 0) skipParts.push(`跳过 ${skippedNoUrlCount} 个无链接职位`)
  if (skippedNon51JobDomainCount > 0) skipParts.push(`过滤 ${skippedNon51JobDomainCount} 个非 https://jobs.51job.com/ 链接`)
  const skipTip = skipParts.length > 0 ? `（${skipParts.join('，')}）` : ''
  if (batchOpenCancelled.value) {
    ElMessage.info(`批量打开已取消。本次共打开了 ${openCount} 个网页${skipTip}。`)
  } else if (openCount > 0) {
    ElMessage.success(`批量打开全部完成！共打开了 ${openCount} 个网页${skipTip}。`)
  } else {
    ElMessage.warning(`未能打开任何详情网页${skipTip}。`)
  }
}

const cancelBatchOpenUrls = () => {
  if (!batchOpening.value) return
  batchOpenCancelled.value = true
  ElMessage.warning('正在停止...')
}

const copyJobInfo = async (job) => {
  if (!job) return
  try {
    const jobName = job.title || ''
    const fullName = job.companyFullName || job.normalizedData?.companyFullName || ''
    const brandName = job.companyName || job.normalizedData?.brandName || ''
    const companyBase = fullName && brandName && fullName !== brandName ? `${fullName} (${brandName})` : (fullName || brandName || '')
    const clientCompany = job.clientCompanyName || job.normalizedData?.clientCompanyName || ''
    const companyDisplay = clientCompany ? `${companyBase} (代招客户：${clientCompany})` : companyBase
    const experience = job.normalizedData?.experience || '不限'
    const degree = job.normalizedData?.degree || '不限'
    
    // 清理职位描述中的 HTML 标签并保留换行
    const rawDesc = job.normalizedData?.jobDesc || ''
    const desc = String(rawDesc)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?[^>]+(>|$)/g, "")
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      
    const textToCopy = `职位名称：${jobName}\n所属公司：${companyDisplay}\n经验：${experience}\n学历：${degree}\n\n岗位职责与要求：\n${desc}`
    
    await navigator.clipboard.writeText(textToCopy)
    ElMessage.success('职位信息已复制到剪贴板！')
  } catch (err) {
    console.error('复制失败:', err)
    ElMessage.error('复制失败，请重试')
  }
}

const toggleFavorite = async (job) => {
  try {
    const newStatus = !job.isFavorited
    const res = await $fetch(`/api/jobs/${job.id}`, {
      method: 'PUT',
      body: { isFavorited: newStatus }
    })
    if (res && res.success) {
      job.isFavorited = newStatus
      jobList.value = [...jobList.value] // Trigger shallowRef reactivity
      ElMessage.success(newStatus ? '已收藏' : '已取消收藏')
    } else {
      ElMessage.error(res?.error || '操作失败')
    }
  } catch (error) {
    console.error('Toggle favorite error:', error)
    ElMessage.error('收藏操作出现异常')
  }
}

const toggleBlacklist = async (job) => {
  const fullName = job.companyFullName || job.normalizedData?.companyFullName || ''
  const brandName = job.companyName || job.normalizedData?.brandName || ''
  const comp = fullName || brandName
  if (!comp) {
    ElMessage.warning('未获取到该职位的公司名称')
    return
  }

  const isCurrentlyBlacklisted = job.isBlacklisted
  try {
    if (isCurrentlyBlacklisted) {
      const res = await $fetch(`/api/blacklist?companyName=${encodeURIComponent(comp)}`, {
        method: 'DELETE'
      })
      if (res && res.success) {
        ElMessage.success(`已将【${comp}】移出黑名单`)
        const matchNames = new Set([brandName, fullName, comp].filter(Boolean))
        jobList.value.forEach(j => {
          const jNames = [j.companyName, j.companyFullName, j.normalizedData?.companyFullName, j.normalizedData?.brandName].filter(Boolean)
          if (jNames.some(n => matchNames.has(n))) {
            j.isBlacklisted = false
          }
        })
        jobList.value = [...jobList.value]
      } else {
        ElMessage.error(res?.error || '操作失败')
      }
    } else {
      const reason = brandName && brandName !== comp ? `用户手动拉黑 (品牌: ${brandName})` : '用户手动拉黑'
      const res = await $fetch('/api/blacklist', {
        method: 'POST',
        body: {
          companyName: comp,
          reason,
          source: 'manual'
        }
      })
      if (res && res.success) {
        ElMessage.success(`已将【${comp}】加入企业黑名单`)
        const matchNames = new Set([brandName, fullName, comp].filter(Boolean))
        jobList.value.forEach(j => {
          const jNames = [j.companyName, j.companyFullName, j.normalizedData?.companyFullName, j.normalizedData?.brandName].filter(Boolean)
          if (jNames.some(n => matchNames.has(n))) {
            j.isBlacklisted = true
          }
        })
        jobList.value = [...jobList.value]
      } else {
        ElMessage.error(res?.error || '拉黑失败')
      }
    }
  } catch (error) {
    console.error('Toggle blacklist error:', error)
    ElMessage.error('拉黑操作出现异常: ' + error.message)
  }
}

// 批量收藏 / 批量取消收藏
const handleBatchFavorite = async (isFavorited = true) => {
  if (selectedJobIds.value.length === 0) {
    ElMessage.warning('请先勾选需要操作的职位')
    return
  }

  batchFavoriting.value = true
  try {
    const res = await $fetch('/api/jobs/batch', {
      method: 'PUT',
      body: {
        ids: selectedJobIds.value,
        isFavorited: isFavorited
      }
    })
    
    if (res && res.success) {
      ElMessage.success(`已成功批量${isFavorited ? '收藏' : '取消收藏'} ${res.count || selectedJobIds.value.length} 个职位`)
      const updatedSet = new Set(selectedJobIds.value)
      jobList.value.forEach(job => {
        if (updatedSet.has(job.id)) {
          job.isFavorited = isFavorited
        }
      })
      jobList.value = [...jobList.value]
      selectedJobIds.value = []
    } else {
      ElMessage.error(res?.error || res?.message || '批量收藏失败')
    }
  } catch (err) {
    console.error('Batch favorite error:', err)
    ElMessage.error('批量收藏发生异常')
  } finally {
    batchFavoriting.value = false
  }
}

// 批量物理删除
const handleBatchDelete = async () => {
  if (selectedJobIds.value.length === 0) {
    ElMessage.warning('请先勾选需要操作的职位')
    return
  }

  const count = selectedJobIds.value.length
  try {
    await ElMessageBox.confirm(
      `确定要彻底删除已选中的 ${count} 个职位吗？此操作将永久删除数据，不可恢复！`,
      '批量删除确认',
      {
        confirmButtonText: '确定删除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger'
      }
    )

    batchDeleting.value = true
    const res = await $fetch('/api/jobs/batch', {
      method: 'DELETE',
      body: {
        ids: selectedJobIds.value
      }
    })

    if (res && res.success) {
      ElMessage.success(`已成功删除 ${res.count ?? count} 个职位`)
      const deletedSet = new Set(selectedJobIds.value)
      jobList.value = jobList.value.filter(job => !deletedSet.has(job.id))
      total.value = Math.max(0, total.value - (res.count ?? count))
      selectedJobIds.value = []
    } else {
      ElMessage.error(res?.error || res?.message || '批量删除失败')
    }
  } catch (e) {
    if (e !== 'cancel') {
      console.error('Batch delete error:', e)
      ElMessage.error('批量删除操作出错')
    }
  } finally {
    batchDeleting.value = false
  }
}

const handleAiDiagnosis = async (job) => {
  if (analyzingIds.value.includes(job.jobId)) return
  
  analyzingIds.value.push(job.jobId)
  try {
    const res = await $fetch('/api/jobs/analyze', {
      method: 'POST',
      body: { jobId: job.jobId }
    })
    
    if (res && res.success && res.data) {
      ElMessage.success('AI诊断完成')
      job.aiResult = res.data
      triggerRef(jobList)
    } else {
      ElMessage.error(res?.error || 'AI诊断失败')
    }
  } catch (error) {
    console.error('AI diagnosis error:', error)
    ElMessage.error('AI诊断出现异常')
  } finally {
    const index = analyzingIds.value.indexOf(job.jobId)
    if (index > -1) analyzingIds.value.splice(index, 1)
  }
}

// 不合适标签弹窗逻辑
const unsuitableModalVisible = ref(false)
const currentTaggingJob = ref(null)
const predefinedTags = ['学历不符', '经验不符', '薪资太低', '外包岗位', '距离太远', '需要外语', '岗位与职责不符']
const selectedTags = ref([])
const customTagInput = ref('')
const savingTags = ref(false)

const openUnsuitableModal = (job) => {
  isBatchUnsuitable.value = false
  currentTaggingJob.value = job
  selectedTags.value = []
  if (job.tags) {
    try {
      const parsedTags = typeof job.tags === 'string' ? JSON.parse(job.tags) : job.tags
      if (Array.isArray(parsedTags)) {
        selectedTags.value = [...parsedTags]
      }
    } catch(e) {}
  }
  customTagInput.value = ''
  unsuitableModalVisible.value = true
}

const openBatchUnsuitableModal = () => {
  if (selectedJobIds.value.length === 0) {
    ElMessage.warning('请先勾选需要操作的职位')
    return
  }
  isBatchUnsuitable.value = true
  currentTaggingJob.value = null
  selectedTags.value = []
  customTagInput.value = ''
  unsuitableModalVisible.value = true
}

const toggleTag = (tag) => {
  if (selectedTags.value.includes(tag)) {
    selectedTags.value = selectedTags.value.filter(t => t !== tag)
  } else {
    selectedTags.value.push(tag)
  }
}

const addCustomTag = () => {
  const tag = customTagInput.value.trim()
  if (tag && !selectedTags.value.includes(tag)) {
    selectedTags.value.push(tag)
  }
  customTagInput.value = ''
}

const removeTag = (tag) => {
  selectedTags.value = selectedTags.value.filter(t => t !== tag)
}

const saveUnsuitableTags = async () => {
  savingTags.value = true
  try {
    if (isBatchUnsuitable.value) {
      // 批量标记不合适
      if (selectedJobIds.value.length === 0) return
      const res = await $fetch('/api/jobs/batch', {
        method: 'PUT',
        body: {
          ids: selectedJobIds.value,
          isHidden: true,
          tags: selectedTags.value
        }
      })

      if (res && res.success) {
        ElMessage.success(`已成功将 ${res.count || selectedJobIds.value.length} 个职位标记为不合适并隐藏`)
        const hiddenSet = new Set(selectedJobIds.value)

        jobList.value.forEach(job => {
          if (hiddenSet.has(job.id)) {
            job.isHidden = true
            job.tags = [...selectedTags.value]
          }
        })

        if (!filterShowHidden.value) {
          jobList.value = jobList.value.filter(j => !hiddenSet.has(j.id))
        } else {
          jobList.value = [...jobList.value]
        }

        selectedJobIds.value = []
        unsuitableModalVisible.value = false
      } else {
        ElMessage.error(res?.error || res?.message || '批量标记失败')
      }
    } else {
      // 单个标记不合适
      if (!currentTaggingJob.value) return
      const res = await $fetch(`/api/jobs/${currentTaggingJob.value.id}`, {
        method: 'PUT',
        body: {
          isHidden: true,
          tags: selectedTags.value
        }
      })
      
      if (res && res.success) {
        ElMessage.success('标记成功并已隐藏职位')
        currentTaggingJob.value.isHidden = true
        currentTaggingJob.value.tags = [...selectedTags.value]
        
        if (!filterShowHidden.value) {
          jobList.value = jobList.value.filter(j => j.jobId !== currentTaggingJob.value.jobId)
        }
        
        unsuitableModalVisible.value = false
      } else {
        ElMessage.error(res?.error || res?.message || '保存失败')
      }
    }
  } catch (error) {
    console.error('Failed to save unsuitable tags:', error)
    ElMessage.error('操作失败')
  } finally {
    savingTags.value = false
  }
}

const handleJobStatusChange = (jobData, status) => {
  if (status === JobStatus.EXPIRED) {
    // Remove the job from the local list so it disappears from the UI
    jobList.value = jobList.value.filter(j => j.jobId !== jobData.jobId)
  }
}

const getPlatformType = (platform) => {
  if (platform === 'Boss直聘') return 'primary'
  if (platform === '51job') return 'warning'
  if (platform === '智联') return 'success'
  if (platform === '猎聘') return 'danger'
  return 'info'
}

const getScoreStyle = (score) => {
  if (!score) return { backgroundColor: '#fee2e2', color: '#b91c1c' }
  if (score >= 80) return { backgroundColor: '#dcfce3', color: '#15803d' } // High match (Green)
  if (score >= 60) return { backgroundColor: '#ffedd5', color: '#c2410c' } // Mid match (Orange)
  return { backgroundColor: '#fee2e2', color: '#b91c1c' } // Low match (Red)
}

const tableRowClassName = ({ row }) => {
  if (row.isBlacklisted) return 'row-blacklisted'
  if (row.isHidden) return 'row-hidden'
  return ''
}

watch(loadMoreTrigger, (el) => {
  if (el) {
    if (observer) {
      observer.disconnect()
    }
    observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasMore.value && !loading.value) {
        loadMore()
      }
    }, { rootMargin: '250px' })
    observer.observe(el)
  }
})

onMounted(() => {
  fetchJobs(false)
  window.addEventListener('message', handleExtensionWindowEvent)
})

onUnmounted(() => {
  window.removeEventListener('message', handleExtensionWindowEvent)
  if (observer) {
    observer.disconnect()
  }
  batchCancelled.value = true
  batchOpenCancelled.value = true
  refreshCancelled.value = true
})
</script>

<style scoped>
.toolbar {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  background: var(--bg-card, #FFFFFF);
  padding: 14px 20px;
  border-radius: var(--radius-m, 14px);
  box-shadow: var(--shadow-card, 0 4px 24px rgba(0,0,0,0.04));
  margin-bottom: 20px;
  position: sticky;
  top: 0;
  z-index: 100;
  gap: 12px;
}
.toolbar-row {
  display: flex;
  align-items: center;
  width: 100%;
}
.toolbar-row.bottom-row {
  justify-content: space-between;
}
.top-tab-row {
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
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
.top-right-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.advanced-filters-panel {
  padding-top: 10px;
  border-top: 1px dashed #e2e8f0;
}
.view-tab-hint {
  font-size: 12.5px;
  color: #64748b;
}
.view-tab-hint strong {
  color: #0f172a;
}

.refresh-controls-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin-bottom: 14px;
}
.refresh-control-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rc-label {
  font-size: 12px;
  color: #64748b;
  font-weight: 500;
}
.refresh-queue-summary {
  min-height: 120px;
}
.cycle-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}
.cycle-stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 8px 6px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}
.cs-label {
  font-size: 11.5px;
  color: #64748b;
  margin-bottom: 2px;
}
.cs-value {
  font-size: 16px;
  font-weight: 700;
  color: #0f172a;
}
.cs-value.is-primary { color: #2563eb; }
.cs-value.is-warning { color: #d97706; }
.cs-value.is-success { color: #16a34a; }
.cs-value.is-danger { color: #dc2626; }
.cycle-progress-bar-wrap {
  margin-bottom: 12px;
  padding: 8px 12px;
  background: #f8fafc;
  border-radius: 8px;
}
.cpb-header {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  color: #475569;
  margin-bottom: 6px;
}
.refresh-progress-box {
  margin-bottom: 12px;
  padding: 10px 12px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 8px;
}
.progress-text {
  font-size: 12.5px;
  color: #1e40af;
  margin-top: 6px;
}
.live-sync-counters {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  flex-wrap: wrap;
}
.rp-header {
  font-size: 12px;
  color: #64748b;
  margin-bottom: 6px;
  font-weight: 500;
}
.auto-cycle-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.auto-cycle-switch-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}
.ac-title {
  font-size: 14px;
  font-weight: 600;
  color: #0f172a;
}
.ac-sub {
  font-size: 12px;
  color: #64748b;
  margin-top: 2px;
}
.auto-cycle-field {
  padding: 8px 12px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}
.hour-range-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.auto-cycle-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}
.paused-platforms-box {
  padding: 10px 12px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
}
.pp-title {
  font-size: 12.5px;
  font-weight: 600;
  color: #b91c1c;
  margin-bottom: 8px;
}
.paused-platform-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12.5px;
  padding: 4px 0;
}
.pp-reason {
  color: #7f1d1d;
}
.auto-cycle-status-box {
  padding: 10px 12px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.acs-row {
  font-size: 12.5px;
  color: #334155;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
.refresh-preview-list {
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 6px 10px;
}
.refresh-preview-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 2px;
  border-bottom: 1px dashed #f1f5f9;
  font-size: 12.5px;
}
.refresh-preview-item:last-child {
  border-bottom: none;
}
.rp-idx {
  color: #94a3b8;
  width: 22px;
  flex-shrink: 0;
}
.rp-title {
  font-weight: 600;
  color: #0f172a;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rp-company {
  color: #64748b;
  max-width: 130px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.toolbar h2 {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
:deep(.table-card) {
  overflow: visible;
}
:deep(.table-card > .el-card__header) {
  position: sticky;
  top: 0;
  z-index: 100;
  padding: 0;
  border-bottom: none;
  background: transparent;
}
.filters {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  width: 100%;
}
.filters-checkboxes {
  display: flex;
  align-items: center;
  gap: 16px;
}
.actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
/* Wide Job Card Styles */
.job-list-vertical {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 4px;
  background: transparent;
}
.loading-more, .no-more {
  text-align: center;
  padding: 15px;
  color: var(--text-secondary, #86868B);
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.is-loading {
  animation: rotating 2s linear infinite;
}
@keyframes rotating {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
.job-card-wide {
  position: relative;
  background: var(--bg-card, #FFFFFF);
  border-radius: var(--radius-l, 20px);
  padding: 24px;
  box-shadow: var(--shadow-card, 0 4px 24px rgba(0,0,0,0.04));
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(0, 0, 0, 0.04);
  transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
  cursor: pointer;
}
.job-card-wide:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-hover, 0 12px 40px rgba(0,0,0,0.08));
}
.job-card-wide.is-blacklisted {
  border: 2px solid var(--error-color, #FF3B30) !important;
  opacity: 0.6;
  background: #fffafa;
}
.job-card-wide.is-selected {
  border: 1.5px solid var(--primary-color, #007AFF) !important;
  background: #f0f7ff;
}

.job-select-checkbox {
  display: flex;
  align-items: center;
  margin-right: 4px;
}
:deep(.job-select-checkbox .el-checkbox) {
  height: auto;
}

.card-score-badge {
  position: absolute;
  top: 24px;
  right: 24px;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  font-size: 15px;
  box-shadow: 0 2px 6px rgba(0,0,0,0.04);
}

.job-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.job-title {
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary, #1D1D1F);
}
.job-salary {
  font-size: 17px;
  font-weight: 700;
  color: var(--error-color, #FF3B30);
}

.job-company {
  margin-bottom: 12px;
}
.company-link {
  color: var(--primary-color, #007AFF);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
}
.company-link:hover {
  text-decoration: underline;
}
.company-brand-sub {
  font-size: 13px;
  font-weight: 500;
  color: #409eff;
  margin-left: 4px;
}

.job-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}
.tag-item {
  display: inline-flex;
  align-items: center;
  background: #F2F2F7;
  color: #636366;
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  border: 1px solid transparent;
  box-sizing: border-box;
  line-height: 1.2;
}

.tag-item.job-lifecycle-badge {
  font-weight: 600;
  border-width: 1px;
  border-style: solid;
  cursor: help;
  transition: all 0.2s ease;
}
.tag-item.job-lifecycle-badge:hover {
  filter: brightness(0.95);
  transform: translateY(-1px);
}

.job-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--text-secondary, #86868B);
  margin-bottom: 12px;
}

.meta-time-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #f8fafc;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid #e2e8f0;
  cursor: pointer;
  transition: all 0.2s ease;
}

.meta-time-trigger:hover {
  background: #eff6ff;
  border-color: #93c5fd;
}

.meta-time-highlight {
  font-weight: 600;
  color: #334155;
}

.meta-timeline-hint {
  font-size: 11px;
  color: #2563eb;
  background: #dbeafe;
  padding: 1px 5px;
  border-radius: 4px;
  font-weight: 500;
}

.meta-job-status {
  color: #64748b;
}

/* Timeline Tooltip Styling */
.timeline-tooltip-content {
  max-width: 320px;
  padding: 6px 2px;
}

.timeline-tooltip-title {
  font-weight: 700;
  font-size: 13px;
  color: #0f172a;
  margin-bottom: 8px;
  border-bottom: 1px solid #f1f5f9;
  padding-bottom: 4px;
}

.timeline-tooltip-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}

.timeline-tooltip-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
}

.step-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-top: 4px;
  flex-shrink: 0;
}

.step-dot.success { background-color: #16a34a; }
.step-dot.primary { background-color: #0284c7; }
.step-dot.warning { background-color: #ea580c; }
.step-dot.info { background-color: #64748b; }

.step-content {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.step-header {
  display: flex;
  gap: 4px;
  align-items: baseline;
}

.step-label {
  font-weight: 600;
  color: #1e293b;
}

.step-val {
  color: #475569;
}

.step-desc {
  font-size: 11px;
  color: #94a3b8;
}

.timeline-tooltip-tip {
  font-size: 11px;
  color: #0369a1;
  background: #f0f9ff;
  padding: 6px 8px;
  border-radius: 6px;
  line-height: 1.4;
  border: 1px solid #bae6fd;
}

.dashed-divider {
  height: 1px;
  border-top: 1px dashed rgba(0,0,0,0.05);
  margin-bottom: 16px;
}

.job-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.footer-left, .footer-right {
  display: flex;
  gap: 8px;
}
:deep(.el-button.is-round) {
  padding: 6px 14px;
  font-weight: 500;
  border: none;
  border-radius: 20px;
  font-size: 12px;
  box-shadow: none;
}
:deep(.el-button.is-round:hover) {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}

</style>
