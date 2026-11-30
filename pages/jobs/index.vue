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
              <el-checkbox v-if="platformFilter === 'Boss直聘'" v-model="filterMissingBossDetail" @change="() => fetchJobs(false)">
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
              
              <el-button type="info" plain size="small" @click="openRefreshQueueModal">
                <el-icon><RefreshCw /></el-icon>&nbsp;分批保鲜更新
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

    <!-- 分批静默保鲜更新弹窗 -->
    <el-dialog
      v-model="refreshModalVisible"
      title="🔄 分批静默保鲜更新"
      width="580px"
      :close-on-click-modal="!refreshRunning"
    >
      <div class="refresh-modal-body">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          style="margin-bottom: 14px;"
        >
          <template #title>
            按优先级每次只静默打开一小批原平台详情页，由浏览器扩展抓取最新状态并自动关闭（已在招则刷新同步时间，已下架则自动归档为失效）。今天更新过的会自动跳过，下次接着更新下一批。
          </template>
        </el-alert>

        <div class="refresh-controls-grid">
          <div class="refresh-control-item">
            <span class="rc-label">更新范围</span>
            <el-select v-model="refreshScope" size="small" style="width: 100%;" :disabled="refreshRunning" @change="fetchRefreshQueue">
              <el-option label="🎯 高价值岗（收藏/跟进/AI≥65分）" value="high_value" />
              <el-option label="📋 全部常规在招岗" value="all_normal" />
            </el-select>
          </div>
          <div class="refresh-control-item">
            <span class="rc-label">目标平台</span>
            <el-select v-model="refreshPlatform" size="small" style="width: 100%;" :disabled="refreshRunning" @change="fetchRefreshQueue">
              <el-option label="全部平台" value="all" />
              <el-option label="Boss直聘" value="Boss直聘" />
              <el-option label="前程无忧 (51job)" value="51job" />
              <el-option label="智联招聘" value="智联" />
              <el-option label="猎聘" value="猎聘" />
            </el-select>
          </div>
          <div class="refresh-control-item">
            <span class="rc-label">未同步天数</span>
            <el-select v-model="refreshStaleDays" size="small" style="width: 100%;" :disabled="refreshRunning" @change="fetchRefreshQueue">
              <el-option label="超过 3 天未更新" :value="3" />
              <el-option label="超过 7 天未更新" :value="7" />
              <el-option label="超过 14 天未更新" :value="14" />
              <el-option label="超过 30 天未更新" :value="30" />
            </el-select>
          </div>
          <div class="refresh-control-item">
            <span class="rc-label">本批数量</span>
            <el-select v-model="refreshLimit" size="small" style="width: 100%;" :disabled="refreshRunning" @change="fetchRefreshQueue">
              <el-option label="10 条 / 批（最稳妥）" :value="10" />
              <el-option label="20 条 / 批（推荐）" :value="20" />
              <el-option label="30 条 / 批" :value="30" />
            </el-select>
          </div>
        </div>

        <div v-loading="refreshQueueLoading" class="refresh-queue-summary">
          <div class="summary-stat">
            <span>当前符合条件的待保鲜队列共 <strong>{{ refreshTotalPending }}</strong> 岗</span>
            <span v-if="refreshQueueJobs.length > 0" style="color: #007aff;">
              本批将更新前 <strong>{{ refreshQueueJobs.length }}</strong> 岗
            </span>
          </div>

          <div v-if="refreshRunning || refreshDoneCount > 0" class="refresh-progress-box">
            <el-progress
              :percentage="refreshQueueJobs.length > 0 ? Math.round((refreshDoneCount / refreshQueueJobs.length) * 100) : 0"
              :status="refreshRunning ? '' : 'success'"
            />
            <div class="progress-text">
              <span v-if="refreshRunning">正在静默打开第 {{ refreshDoneCount + 1 }} / {{ refreshQueueJobs.length }} 岗：{{ refreshCurrentJobLabel }}</span>
              <span v-else>本批已完成 {{ refreshDoneCount }} 岗的后台保鲜触发</span>
            </div>
          </div>

          <div v-if="refreshQueueJobs.length > 0" class="refresh-preview-list">
            <div v-for="(item, idx) in refreshQueueJobs" :key="item.id" class="refresh-preview-item">
              <span class="rp-idx">{{ idx + 1 }}.</span>
              <span class="rp-title">{{ item.title }}</span>
              <span class="rp-company">{{ item.companyName }}</span>
              <el-tag size="small" type="info">{{ item.platform }}</el-tag>
              <el-tag v-if="item.isTracking" size="small" type="warning">收藏/跟进</el-tag>
              <el-tag v-else-if="item.aiScore !== null" size="small" type="success">{{ item.aiScore }}分</el-tag>
            </div>
          </div>
          <el-empty v-else-if="!refreshQueueLoading" description="太棒了！当前条件下暂无需要保鲜的过期风险岗位" :image-size="60" />
        </div>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <el-button :disabled="refreshRunning" @click="refreshModalVisible = false">关闭</el-button>
          <el-button
            v-if="!refreshRunning"
            type="primary"
            :disabled="refreshQueueJobs.length === 0 || refreshQueueLoading"
            @click="startBatchRefreshQueue"
          >
            🚀 开始本批更新 ({{ refreshQueueJobs.length }} 岗)
          </el-button>
          <el-button v-else type="danger" @click="stopBatchRefreshQueue">
            ⏹ 停止更新
          </el-button>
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

// 分批静默保鲜更新状态
const refreshModalVisible = ref(false)
const refreshScope = ref('high_value')
const refreshPlatform = ref('all')
const refreshStaleDays = ref(7)
const refreshLimit = ref(20)
const refreshQueueLoading = ref(false)
const refreshTotalPending = ref(0)
const refreshQueueJobs = ref([])
const refreshRunning = ref(false)
const refreshCancelled = ref(false)
const refreshDoneCount = ref(0)
const refreshCurrentJobLabel = ref('')

const fetchRefreshQueue = async () => {
  refreshQueueLoading.value = true
  try {
    const res = await $fetch('/api/jobs/refresh-queue', {
      params: {
        scope: refreshScope.value,
        platform: refreshPlatform.value,
        staleDays: refreshStaleDays.value,
        limit: refreshLimit.value
      }
    })
    if (res?.success && res.data) {
      refreshTotalPending.value = res.data.totalPending || 0
      refreshQueueJobs.value = res.data.jobs || []
    }
  } catch (e) {
    console.error('Failed to fetch refresh queue:', e)
    ElMessage.error('获取待保鲜队列失败')
  } finally {
    refreshQueueLoading.value = false
  }
}

const openRefreshQueueModal = () => {
  refreshDoneCount.value = 0
  refreshCurrentJobLabel.value = ''
  refreshModalVisible.value = true
  fetchRefreshQueue()
}

const startBatchRefreshQueue = async () => {
  if (refreshQueueJobs.value.length === 0) return
  refreshRunning.value = true
  refreshCancelled.value = false
  refreshDoneCount.value = 0

  for (const job of refreshQueueJobs.value) {
    if (refreshCancelled.value) break
    refreshCurrentJobLabel.value = `${job.companyName} - ${job.title}`
    const originalUrl = job.jobUrl
    if (originalUrl) {
      const separator = originalUrl.includes('?') ? '&' : '?'
      const closeDelay = Math.floor(Math.random() * (4500 - 2500 + 1)) + 2500
      const autoCloseUrl = `${originalUrl}${separator}auto_close=1&close_delay=${closeDelay}`
      window.postMessage({
        action: 'OPEN_BACKGROUND_TAB',
        url: autoCloseUrl,
        closeDelay
      }, window.location.origin)
    }
    refreshDoneCount.value++
    if (refreshDoneCount.value < refreshQueueJobs.value.length && !refreshCancelled.value) {
      const waitMs = Math.floor(Math.random() * (5000 - 3000 + 1)) + 3000
      await new Promise(resolve => setTimeout(resolve, waitMs))
    }
  }

  refreshRunning.value = false
  if (refreshCancelled.value) {
    ElMessage.info(`已停止保鲜更新，本次已触发 ${refreshDoneCount.value} 个岗位`)
  } else {
    ElMessage.success(`本批 ${refreshDoneCount.value} 个岗位已触发静默保鲜更新`)
  }
  // 稍等扩展回传完成后刷新队列与主列表
  setTimeout(() => {
    fetchRefreshQueue()
    fetchJobs(false)
  }, 2500)
}

const stopBatchRefreshQueue = () => {
  refreshCancelled.value = true
  ElMessage.warning('正在停止...')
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

// 极简 Tab 分层状态
const viewTabs = [
  {
    key: 'recommended',
    label: '🎯 精选可投',
    desc: '自动排除已失效、不合适、黑名单、僵尸岗及超30天未更新，仅看 AI 评分 ≥ 65 分'
  },
  {
    key: 'active',
    label: '🔥 近期有效',
    desc: '近30天内仍在同步的常规在招岗位（含未诊断或低分岗位）'
  },
  {
    key: 'favorites',
    label: '⭐ 已收藏/跟进',
    desc: '你收藏过或已在看板跟进中的岗位（永久保留）'
  },
  {
    key: 'archived',
    label: '📦 历史归档',
    desc: '已失效、标记不合适、或超30天未更新的历史数据（保留供分析）'
  }
]
const activeViewTab = ref('recommended')
const showAdvancedFilters = ref(false)
const tabCounts = ref({})
const currentViewTabInfo = computed(() => viewTabs.find(t => t.key === activeViewTab.value) || viewTabs[0])

const statusFilter = ref(JobStatus.NORMAL)
const filterFavoritesOnly = ref(false)
const filterShowHidden = ref(false)
const filterShowBlacklisted = ref(false)
const filterMissingBossDetail = ref(false)
const headhunterFilter = ref('all')
const hrActiveFilter = ref('all')
const minAiScoreFilter = ref(65)

const platformFilter = ref('all')
const cityFilter = ref('all')
const educationFilter = ref('all')
const keywordFilter = ref('')
const aiDiagnosisFilter = ref('all')
const salaryFilter = ref('all')
const lifecycleFilter = ref('all')
const sortBy = ref('aiScoreDesc')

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
  if (filterMissingBossDetail.value) count++
  const defaultMinScore = activeViewTab.value === 'recommended' ? 65 : 0
  if (minAiScoreFilter.value !== defaultMinScore) count++
  return count
})

const switchViewTab = (tabKey) => {
  activeViewTab.value = tabKey
  if (tabKey === 'recommended') {
    minAiScoreFilter.value = 65
    sortBy.value = 'aiScoreDesc'
  } else {
    minAiScoreFilter.value = 0
    sortBy.value = 'updatedAt'
  }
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
  filterMissingBossDetail.value = false
  minAiScoreFilter.value = activeViewTab.value === 'recommended' ? 65 : 0
  sortBy.value = activeViewTab.value === 'recommended' ? 'aiScoreDesc' : 'updatedAt'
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
      filterMissingBossDetail: filterMissingBossDetail.value,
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
          filterMissingBossDetail: String(filterMissingBossDetail.value),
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

  // 1. 如果有复选框勾选的职位，优先打开选中的职位
  const hasSelection = selectedJobIds.value.length > 0
  const confirmMsg = hasSelection
    ? `准备批量打开已勾选的 ${selectedJobIds.value.length} 个职位原网页。程序会以随机间隔（约 1.5 ~ 3.5 秒）依次打开网页，各标签页在加载后保留随机时间（约 2 ~ 4.5 秒）自动关闭。是否开始？（随时可取消）`
    : `准备开始批量打开原网页。程序会自动向下翻页并打开网页，每次打开间隔随机（约 1.5 ~ 3.5 秒），标签页会在加载后保留随机时间（约 2 ~ 4.5 秒）自动关闭。是否开始？（随时可点击右上角取消）`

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

  while (!batchOpenCancelled.value) {
    const jobsToOpen = jobList.value.filter(job => {
      if (job._hasOpened) return false
      if (hasSelection) return selectedJobIds.value.includes(job.id || job.jobId)
      return true
    })
    
    if (jobsToOpen.length > 0) {
      const job = jobsToOpen[0]
      job._hasOpened = true
      openCount++

      // 依托页面上的卡片：滚动到该卡片位置
      const cardElement = document.getElementById(`job-card-${job.jobId}`)
      if (cardElement) {
        cardElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }

      const originalUrl = job.normalizedData?.jobUrl || job.jobUrl
      if (originalUrl) {
        const separator = originalUrl.includes('?') ? '&' : '?'
        // 随机关闭时间：2000ms ~ 4500ms（2 ~ 4.5 秒，时间不要太久）
        const closeDelay = Math.floor(Math.random() * (4500 - 2000 + 1)) + 2000
        const autoCloseUrl = `${originalUrl}${separator}auto_close=1&close_delay=${closeDelay}`
        
        // 发送消息给浏览器扩展，由扩展真正在后台静默打开新标签页
        window.postMessage({ 
          action: 'OPEN_BACKGROUND_TAB', 
          url: autoCloseUrl,
          closeDelay
        }, window.location.origin)
      }
      
      // 等待随机间隔后再打开下一个：1500ms ~ 3500ms（1.5 ~ 3.5 秒，时间不要太久且有随机抖动）
      const openInterval = Math.floor(Math.random() * (3500 - 1500 + 1)) + 1500
      await new Promise(resolve => setTimeout(resolve, openInterval))
    } else {
      if (hasSelection) {
        break
      }
      if (hasMore.value) {
        try {
          const hasMoreData = await loadNextPage()
          if (!hasMoreData && !hasMore.value) {
            break
          }
          await new Promise(resolve => setTimeout(resolve, 500))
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
  if (batchOpenCancelled.value) {
    ElMessage.info(`批量打开已取消。本次共打开了 ${openCount} 个网页。`)
  } else {
    ElMessage.success(`批量打开全部完成！共打开了 ${openCount} 个网页。`)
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
})

onUnmounted(() => {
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
  min-height: 100px;
}
.summary-stat {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: #334155;
  margin-bottom: 10px;
  padding: 8px 12px;
  background: #f8fafc;
  border-radius: 8px;
}
.refresh-progress-box {
  margin-bottom: 12px;
  padding: 10px 12px;
  background: #eff6ff;
  border-radius: 8px;
}
.progress-text {
  font-size: 12.5px;
  color: #1e40af;
  margin-top: 6px;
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
