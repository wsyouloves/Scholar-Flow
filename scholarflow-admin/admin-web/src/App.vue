<script setup>
import { computed, reactive, ref, watch } from 'vue'
import axios from 'axios'
import AdminModule from './AdminModule.vue'
import { ElMessage, ElMessageBox } from 'element-plus'

const api = axios.create({ baseURL: '/api' })
const token = ref(sessionStorage.getItem('scholarflow-session') || '')
const login = reactive({ username: '', password: '' })
const section = ref('meeting')
const profile = ref(null)
const adminName = ref(sessionStorage.getItem('scholarflow-username') || 'Admin')
const detail = ref(null)
const details = ref(false)
const summary = ref(null)
const filters = reactive({ page: 1, size: 20, query: '', category: '', level: '' })
const items = ref([])
const groups = ref([])
const total = ref(0)
const busy = ref(false)
const submitting = ref(false)
const dialog = ref(false)
const fileInput = ref()
const form = ref({})
const navigation = [
  { key: 'stats', label: '工作台' },
  { key: 'meeting', label: '会议管理' },
  { key: 'journal', label: '期刊管理' },
  { key: 'knowledge', label: '知识库管理', disabled: true },
  { key: 'data', label: '数据导入导出' },
  { key: 'users', label: '用户管理', permission: 'USER_MANAGE' },
  { key: 'roles', label: '角色权限', permission: 'USER_MANAGE' },
  { key: 'logs', label: '操作日志', permission: 'AUDIT_READ' },
  { key: 'settings', label: '系统设置', disabled: true }
]
const allowed = permission => profile.value?.permissions.includes(permission) === true
const visibleNavigation = computed(() => navigation.filter(item => !item.permission || allowed(item.permission)))
const systemSection = computed(() => ['users', 'roles', 'logs'].includes(section.value))
const canEditCatalog = computed(() => allowed('CATALOG_WRITE'))
const names = Object.fromEntries(navigation.map(item => [item.key, item.label]))
const isMeeting = computed(() => section.value === 'meeting')
const isCatalog = computed(() => isMeeting.value || section.value === 'journal')
const meetingMetrics = [
  { key: 'total', label: '会议总数' },
  { key: 'gradeA', label: 'CCF A 类' },
  { key: 'upcoming', label: '近期截稿', description: '未来 30 天内截止' },
  { key: 'pending', label: '待维护', description: '截稿日期为空或格式无效' }
]
const levels = ['A', 'B', 'C', 'None']
const common = {
  title: '标题', ccfLevel: 'CCF 等级', category: '分类', officialUrl: '官网链接',
  keywords: '关键词（JSON）', description: '摘要', introduction: '简介', deadlineNote: '截稿说明'
}
const fields = computed(() => ({
  ...common, ...(section.value === 'meeting'
    ? { shortTitle: '会议简称', location: '地点', deadline: '截稿日期' }
    : { shortTitle: '简称', publisher: '出版社', impactFactor: '影响因子', issn: 'ISSN', submissionUrl: '投稿链接' })
}))
const endpoint = computed(() => '/catalog/' + section.value)
let requestNumber = 0

api.interceptors.request.use(config => {
  if (token.value && config.url !== '/session') config.headers.Authorization = 'Bearer ' + token.value
  return config
})
api.interceptors.response.use(response => response, error => {
  if (error.response?.status === 401 && error.config?.url !== '/session') logout()
  return Promise.reject(error)
})

function logout() {
  sessionStorage.removeItem('scholarflow-session')
  sessionStorage.removeItem('scholarflow-username')
  token.value = ''
  adminName.value = 'Admin'
  profile.value = null
  section.value = 'meeting'
  dialog.value = false
  details.value = false
}
function showError(error) {
  const response = error.response
  const message = response?.data?.detail || response?.data?.message
  ElMessage.error(message || (response?.status === 401 ? '请检查用户名与密码' :
    response?.status === 400 ? '请检查必填字段与格式' : error.message || '操作失败'))
}
async function signIn() {
  submitting.value = true
  try {
    const { data } = await api.post('/session', login)
    sessionStorage.setItem('scholarflow-session', data.token)
    sessionStorage.setItem('scholarflow-username', login.username)
    adminName.value = login.username
    token.value = data.token
    login.password = ''
  } catch (error) { showError(error) }
  finally { submitting.value = false }
}
async function load() {
  const request = ++requestNumber
  if (!token.value || section.value === 'data' || systemSection.value) { busy.value = false; return }
  const meeting = isMeeting.value
  busy.value = true
  const isStats = section.value === 'stats'
  try {
    const { data } = await api.get(endpoint.value, { params: isStats ? {} : { ...filters } })
    if (request !== requestNumber) return
    if (isStats) groups.value = data
    else { items.value = data.items; total.value = data.total }
    if (meeting) {
      const response = await api.get('/catalog/meeting/summary')
      if (request === requestNumber) summary.value = response.data
    }
  } catch (error) { if (request === requestNumber) showError(error) }
  finally { if (request === requestNumber) busy.value = false }
}
watch(token, async value => {
  profile.value = null
  if (!value) return
  try {
    const { data } = await api.get('/admin/me')
    if (token.value === value) {
      profile.value = data
      adminName.value = data.username
    }
  } catch (error) {
    if (token.value === value && error.response?.status !== 401) showError(error)
  }
}, { immediate: true })

watch([token, section], () => {
  Object.assign(filters, { page: 1, query: '', category: '', level: '' })
  items.value = []
  total.value = 0
  summary.value = null
  details.value = false
  load()
}, { immediate: true })

function deadlineMaintained(value) {
  const text = value?.trim() || ''
  const date = text.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const day = new Date(date)
  if (Number.isNaN(day.valueOf()) || day.toISOString().slice(0, 10) !== date) return false
  return text.length === 10 || (/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(text) && Number.isFinite(Date.parse(text)))
}
function openDetails(row) {
  detail.value = row
  details.value = true
}
function openEditor(row) {
  form.value = row ? { ...row } : { ccfLevel: 'None' }
  dialog.value = true
}
async function save() {
  if (!form.value.title?.trim()) { ElMessage.warning('请填写标题'); return }
  submitting.value = true
  try {
    if (form.value.id) await api.put(endpoint.value + '/' + form.value.id, form.value)
    else await api.post(endpoint.value, form.value)
    dialog.value = false
    ElMessage.success('已保存')
    await load()
  } catch (error) { showError(error) }
  finally { submitting.value = false }
}
async function remove(row) {
  try {
    await ElMessageBox.confirm('删除「' + row.title + '」？', '确认删除', { type: 'warning' })
  } catch { return }
  try {
    await api.delete(endpoint.value + '/' + row.id)
    if (items.value.length === 1 && filters.page > 1) filters.page--
    ElMessage.success('已删除')
    await load()
  } catch (error) { showError(error) }
}
function search() { filters.page = 1; load() }
function count(kind) {
  return groups.value.filter(row => row.kind === kind).reduce((sum, row) => sum + row.count, 0)
}

async function download(template = false) {
  const kind = section.value
  const keys = [...Object.keys(fields.value), 'legacyId']
  try {
    const { default: ExcelJS } = await import('exceljs')
    const rows = template ? [] : (await api.get('/catalog/' + kind + '/export')).data
    const book = new ExcelJS.Workbook()
    const sheet = book.addWorksheet(kind)
    sheet.addRow(keys)
    for (const row of rows) sheet.addRow(keys.map(key => row[key] ?? ''))
    const buffer = await book.xlsx.writeBuffer()
    const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    const link = document.createElement('a')
    link.href = url
    link.download = kind + (template ? '-template.xlsx' : '.xlsx')
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (error) { showError(error) }
}
async function upload(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  const target = endpoint.value
  const allowed = new Set([...Object.keys(fields.value), 'legacyId'])
  submitting.value = true
  try {
    if (file.size > 4 * 1024 * 1024) throw new Error('文件大小不能超过 4 MB')
    const { default: ExcelJS } = await import('exceljs')
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(await file.arrayBuffer())
    const sheet = book.worksheets[0]
    if (!sheet || sheet.rowCount > 2001) throw new Error('每次最多导入 2000 行')
    const headers = []
    const seen = new Set()
    sheet.getRow(1).eachCell((cell, index) => {
      const key = cell.text.trim()
      if (!allowed.has(key) || seen.has(key)) throw new Error('表头无效，请使用导入模板')
      seen.add(key)
      headers[index] = key
    })
    if (!seen.has('title') || !seen.has('ccfLevel')) throw new Error('表头须包含 title 和 ccfLevel')
    const rows = []
    sheet.eachRow({ includeEmpty: true }, (row, index) => {
      if (index === 1) return
      const item = {}
      headers.forEach((key, column) => {
        const cell = row.getCell(column)
        if (cell.formula) throw new Error('请将第 ' + index + ' 行公式转换为普通值')
        const value = cell.text.trim()
        if (value) item[key] = key === 'legacyId' ? Number(value) :
          key === 'deadline' && cell.value instanceof Date ? cell.value.toISOString().slice(0, 10) : value
      })
      rows.push(item)
    })
    while (rows.length && !Object.keys(rows.at(-1)).length) rows.pop()
    const { data } = await api.post(target + '/import', rows)
    ElMessage.success('已导入 ' + data.imported + ' 条')
    await load()
  } catch (error) { showError(error) }
  finally { submitting.value = false }
}
</script>

<template>
  <div v-if="!token" class="login">
    <el-card class="login-card" shadow="never">
      <h1>ScholarFlow</h1>
      <p>管理平台</p>
      <el-form label-position="top" @submit.prevent="signIn">
        <el-form-item label="用户名"><el-input v-model="login.username" autocomplete="username" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="login.password" type="password" autocomplete="current-password" show-password /></el-form-item>
        <el-button type="primary" native-type="submit" :loading="submitting">登录</el-button>
      </el-form>
    </el-card>
  </div>
  <div v-else class="shell">
    <aside class="sidebar">
      <div class="brand">ScholarFlow<small>ADMIN CONSOLE</small></div>
      <nav aria-label="管理导航">
        <button v-for="item in visibleNavigation" :key="item.key" :disabled="item.disabled"
          :title="item.disabled ? '暂未开放' : undefined"
          :aria-current="section === item.key ? 'page' : undefined"
          @click="section = item.key">
          <span class="nav-icon" aria-hidden="true"></span>{{ item.label }}
        </button>
      </nav>
    </aside>
    <div class="workspace">
      <header class="topbar">
        <div class="breadcrumbs">首页 <span v-if="isCatalog">/ 学术资源</span> / {{ names[section] }}</div>
        <el-dropdown trigger="click" @command="logout">
          <button class="account" type="button" aria-label="管理员菜单"><span aria-hidden="true"></span>{{ adminName }}</button>
          <template #dropdown><el-dropdown-menu><el-dropdown-item command="logout">退出登录</el-dropdown-item></el-dropdown-menu></template>
        </el-dropdown>
      </header>
      <main>
        <h1>{{ names[section] }}</h1>
        <div v-if="section === 'stats'" v-loading="busy">
          <div class="metrics">
            <div v-for="kind in ['meeting', 'journal']" :key="kind" class="metric">
              <span>{{ kind === 'meeting' ? '会议总数' : '期刊总数' }}</span><strong>{{ count(kind) }}</strong>
            </div>
          </div>
          <el-card shadow="never" header="CCF 等级分布">
            <el-table :data="groups">
              <el-table-column label="类型"><template #default="{ row }">{{ row.kind === 'meeting' ? '会议' : '期刊' }}</template></el-table-column>
              <el-table-column prop="ccfLevel" label="等级" />
              <el-table-column prop="count" label="数量" />
            </el-table>
          </el-card>
        </div>
        <AdminModule v-else-if="systemSection" :section="section" :api="api" />
        <el-card v-else-if="section === 'data'" shadow="never">
          <el-button @click="section = 'meeting'">会议数据</el-button>
          <el-button @click="section = 'journal'">期刊数据</el-button>
        </el-card>
        <template v-else>
          <div v-if="section === 'meeting'" class="metrics" v-loading="busy">
            <div v-for="metric in meetingMetrics" :key="metric.key" class="metric" :title="metric.description">
              <span>{{ metric.label }}</span><strong>{{ summary?.[metric.key] ?? '—' }}</strong>
            </div>
          </div>
          <section class="catalog-panel" :aria-label="names[section]">
            <form class="toolbar" @submit.prevent="search">
              <el-input v-model="filters.query" :aria-label="isMeeting ? '会议名称或简称' : '期刊名称或简称'"
                :placeholder="isMeeting ? '会议名称 / 简称' : '期刊名称 / 简称'" clearable />
              <el-select v-model="filters.level" aria-label="CCF 等级" placeholder="CCF 等级" clearable>
                <el-option v-for="level in levels" :key="level" :value="level" :label="level === 'None' ? '未评级' : level" />
              </el-select>
              <el-input v-model="filters.category" aria-label="研究领域" placeholder="研究领域" clearable />
              <el-button type="primary" native-type="submit">查询</el-button>
            </form>
            <div class="actions">
              <el-button v-if="canEditCatalog" type="primary" @click="openEditor()">+ 新增{{ isMeeting ? '会议' : '期刊' }}</el-button>
              <el-dropdown v-if="canEditCatalog" split-button :disabled="submitting" @click="fileInput.click()" @command="download(true)">
                批量导入
                <template #dropdown><el-dropdown-menu><el-dropdown-item command="template">下载导入模板</el-dropdown-item></el-dropdown-menu></template>
              </el-dropdown>
              <el-button @click="download()">导出数据</el-button>
              <input ref="fileInput" type="file" accept=".xlsx" hidden @change="upload">
            </div>
            <el-table v-loading="busy" :data="items" row-key="id" class="catalog-table">
              <el-table-column prop="id" label="ID" width="48" />
              <el-table-column :label="isMeeting ? '会议简称' : '期刊简称'" min-width="117" show-overflow-tooltip>
                <template #default="{ row }"><strong>{{ row.shortTitle || row.title }}</strong></template>
              </el-table-column>
              <el-table-column label="CCF" width="67">
                <template #default="{ row }">{{ row.ccfLevel === 'None' ? '—' : row.ccfLevel }}</template>
              </el-table-column>
              <el-table-column prop="category" label="研究领域" min-width="110" show-overflow-tooltip />
              <el-table-column v-if="isMeeting" label="截稿状态" min-width="113">
                <template #default="{ row }">
                  <span :class="deadlineMaintained(row.deadline) ? 'maintained' : 'pending'">
                    {{ deadlineMaintained(row.deadline) ? '已维护' : '待维护' }}
                  </span>
                </template>
              </el-table-column>
              <el-table-column v-else prop="issn" label="ISSN" min-width="113" />
              <el-table-column label="操作" width="174">
                <template #default="{ row }">
                  <el-button v-if="canEditCatalog" link type="primary" @click="openEditor(row)">编辑</el-button>
                  <el-button link type="primary" @click="openDetails(row)">详情</el-button>
                  <el-button v-if="canEditCatalog" link type="danger" @click="remove(row)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
            <footer class="table-footer">
              <span>共 {{ total }} 条记录</span>
              <el-pagination v-model:current-page="filters.page" :page-size="filters.size" :total="total"
                :pager-count="5" layout="prev, pager, next" background @current-change="load" />
            </footer>
          </section>
        </template>
      </main>
    </div>
    <el-dialog v-model="details" :title="isMeeting ? '会议详情' : '期刊详情'" width="min(640px, 95vw)">
      <el-descriptions v-if="detail" :column="1" border>
        <el-descriptions-item v-for="(label, key) in fields" :key="key" :label="label">
          {{ detail[key] || '—' }}
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
    <el-dialog v-model="dialog" :title="form.id ? '编辑资源' : '新增资源'" width="min(640px, 95vw)" :close-on-click-modal="false">
      <el-form label-position="top" @submit.prevent="save">
        <el-form-item v-for="(label, key) in fields" :key="key" :label="label" :required="key === 'title' || key === 'ccfLevel'">
          <el-select v-if="key === 'ccfLevel'" v-model="form[key]">
            <el-option v-for="level in levels" :key="level" :value="level" :label="level === 'None' ? '未评级' : level" />
          </el-select>
          <el-input v-else v-model="form[key]" :type="['description', 'introduction', 'deadlineNote'].includes(key) ? 'textarea' : 'text'" />
        </el-form-item>
        <el-button type="primary" native-type="submit" :loading="submitting">保存</el-button>
        <el-button @click="dialog = false">取消</el-button>
      </el-form>
    </el-dialog>
  </div>
</template>

<style>
:root { --el-color-primary: #3976bb; --el-color-danger: #c65150; }
* { box-sizing: border-box; }
body { margin: 0; background: #eff3f8; color: #223248; font: 14px Inter, "Microsoft YaHei", sans-serif; }
h1 { margin: 0 0 11px; font-size: 23px; line-height: 1.3; }
.login { min-height: 100vh; display: grid; place-items: center; background: #223145; }
.login-card { width: min(400px, 92vw); padding: 18px; }
.login-card p { color: #52647a; margin-bottom: 26px; }
.login-card .el-button { width: 100%; }
.shell { min-height: 100vh; display: grid; grid-template-columns: 200px minmax(0, 1fr); }
.sidebar { background: #223145; color: #dce5ef; }
.brand { padding: 13px 17px 22px; color: #fff; font-size: 19px; font-weight: 700; }
.brand small { display: block; margin-top: 6px; color: #b9c8d8; font-size: 10px; font-weight: 400; }
.sidebar nav { padding: 0 8px 20px; }
.sidebar nav button { width: 100%; min-height: 41px; margin-bottom: 6px; padding: 0 13px; display: flex; align-items: center; gap: 12px; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; font-size: 16px; text-align: left; cursor: pointer; }
.sidebar nav button:disabled { cursor: default; }
.sidebar nav button:not(:disabled):hover { background: #2e4560; }
.sidebar nav button[aria-current="page"] { background: #376fb1; color: white; }
.nav-icon { width: 11px; height: 11px; flex: 0 0 11px; border-radius: 3px; background: #8498ae; }
[aria-current="page"] .nav-icon { background: white; }
.topbar { height: 57px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 24px 0 18px; background: white; }
.breadcrumbs { color: #657996; font-size: 13px; }
.account { display: flex; align-items: center; gap: 8px; padding: 0; border: 0; background: transparent; color: #425572; font: inherit; cursor: pointer; }
.account > span { display: block; width: 31px; height: 31px; border-radius: 50%; background: #dce7f5; }
main { padding: 11px 11px 20px 18px; }
.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
.metric { display: flex; flex-direction: column; justify-content: center; min-height: 77px; padding: 8px 14px; border-radius: 7px; background: white; }
.metric span { color: #657996; font-size: 13px; }
.metric strong { color: #325e99; font-size: 29px; font-weight: 700; line-height: 1.25; }
.catalog-panel { padding: 15px 14px 6px; background: white; border-radius: 7px; }
.toolbar, .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 13px; }
.toolbar .el-input { width: 125px; }
.toolbar .el-input:first-child { width: 165px; }
.toolbar .el-select { width: 113px; }
.actions .el-button { margin-left: 0; }
.catalog-table { --el-table-header-bg-color: #eaf0f6; --el-table-header-text-color: #425673; --el-table-text-color: #425572; --el-table-border-color: #e3eaf3; }
.catalog-table th.el-table__cell, .catalog-table td.el-table__cell { padding: 5px 0; }
.catalog-table .cell { padding: 0 10px; }
.catalog-table .el-button + .el-button { margin-left: 14px; }
.maintained { color: #447e50; }
.pending { color: #996915; }
.table-footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 5px; color: #657996; font-size: 13px; }
@media (max-width: 760px) {
  .shell { grid-template-columns: 155px minmax(0, 1fr); }
  .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 540px) {
  .shell { display: block; }
  .brand { padding-bottom: 12px; }
  .sidebar nav { display: flex; gap: 4px; overflow-x: auto; padding-bottom: 6px; }
  .sidebar nav button { width: auto; flex: 0 0 auto; padding: 0 8px; font-size: 13px; }
  .sidebar nav button:disabled { display: none; }
  .topbar, main { padding-left: 10px; padding-right: 10px; }
  .catalog-panel { padding: 10px; }
}
</style>
