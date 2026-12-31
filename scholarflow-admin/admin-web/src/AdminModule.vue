<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

const props = defineProps({
  api: { type: Function, required: true },
  section: { type: String, required: true }
})
const roleNames = { ADMIN: '管理员', EDITOR: '资源编辑员', AUDITOR: '审计员', VIEWER: '只读用户' }
const capabilities = {
  CATALOG_READ: '查看与导出会议、期刊', CATALOG_WRITE: '新增、编辑、删除与导入资源',
  USER_MANAGE: '管理账号和分配角色', AUDIT_READ: '查看操作日志', INDEX_REBUILD: '回填推荐索引'
}
const actions = {
  LOGIN: '登录', USER_CREATE: '新增账号', USER_UPDATE: '更新账号',
  CATALOG_CREATE: '新增资源', CATALOG_UPDATE: '编辑资源', CATALOG_DELETE: '删除资源',
  CATALOG_IMPORT: '批量导入', CATALOG_EXPORT: '导出资源', INDEX_REBUILD: '回填索引'
}
const types = { account: '账号', meeting: '会议', journal: '期刊', catalog: '资源目录' }
const filters = reactive({ query: '', actor: '', action: '' })
const page = ref(1)
const size = 20
const total = ref(0)
const rows = ref([])
const busy = ref(false)
const saving = ref(false)
const editor = ref(false)
const original = ref(null)
const form = reactive({ username: '', password: '', role: 'VIEWER', enabled: true })
const editing = computed(() => original.value !== null)
let request = 0

const errorMessage = error => error.response?.data?.message || error.response?.data?.detail || '操作失败，请重试'

async function load() {
  const id = ++request
  const section = props.section
  busy.value = true
  const params = { page: page.value, size }
  if (section === 'users') params.query = filters.query
  if (section === 'logs') Object.assign(params, { actor: filters.actor, action: filters.action })
  try {
    const { data } = await props.api.get('/admin/' + section, { params })
    if (id !== request) return
    rows.value = section === 'roles' ? data : data.items
    total.value = section === 'roles' ? data.length : data.total
  } catch (error) {
    if (id === request && error.response?.status !== 401) ElMessage.error(errorMessage(error))
  } finally {
    if (id === request) busy.value = false
  }
}
watch(() => props.section, () => {
  rows.value = []
  total.value = 0
  Object.assign(filters, { query: '', actor: '', action: '' })
  page.value = 1
  editor.value = false
  load()
}, { immediate: true })

function search() {
  page.value = 1
  load()
}

function open(row) {
  original.value = row || null
  Object.assign(form, { username: row?.username ?? '', password: '', role: row?.role ?? 'VIEWER',
    enabled: row?.enabled ?? true })
  editor.value = true
}

async function save() {
  if (!editing.value && !/^[A-Za-z0-9_.-]{3,64}$/.test(form.username)) {
    ElMessage.warning('账号需为 3 至 64 位字母、数字、点、下划线或连字符')
    return
  }
  if ((!editing.value || form.password) && (form.password.trim().length === 0 || form.password.length < 8)) {
    ElMessage.warning('密码至少 8 个字符')
    return
  }
  saving.value = true
  try {
    if (editing.value) {
      const { role, enabled, password } = form
      await props.api.put('/admin/users/' + encodeURIComponent(original.value.username), { role, enabled, password })
    } else {
      const { username, role, password } = form
      await props.api.post('/admin/users', { username, role, password })
    }
    editor.value = false
    ElMessage.success('已保存')
    await load()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

function time(value) {
  return new Date(value).toLocaleString('zh-CN', { hour12: false })
}
</script>

<template>
  <section class="catalog-panel system-panel">
    <form v-if="section !== 'roles'" class="toolbar" @submit.prevent="search">
      <el-input v-if="section === 'users'" v-model="filters.query" placeholder="搜索账号" aria-label="搜索账号" clearable />
      <template v-else>
        <el-input v-model="filters.actor" placeholder="操作账号" aria-label="操作账号" clearable />
        <el-select v-model="filters.action" placeholder="操作类型" aria-label="操作类型" clearable>
          <el-option v-for="(label, action) in actions" :key="action" :label="label" :value="action" />
        </el-select>
      </template>
      <el-button type="primary" native-type="submit">查询</el-button>
      <el-button v-if="section === 'users'" @click="open()">+ 新增账号</el-button>
    </form>
    <el-table :key="section" v-loading="busy" :data="rows" class="catalog-table">
      <template v-if="section === 'users'">
        <el-table-column prop="username" label="账号" min-width="130" />
        <el-table-column label="角色" min-width="105">
          <template #default="{ row }">{{ roleNames[row.role] }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }"><el-tag :type="row.enabled ? 'success' : 'info'">{{ row.enabled ? '启用' : '停用' }}</el-tag></template>
        </el-table-column>
        <el-table-column label="操作" min-width="110">
          <template #default="{ row }">
            <span v-if="row.bootstrap">内置账号</span>
            <el-button v-else link type="primary" @click="open(row)">编辑</el-button>
          </template>
        </el-table-column>
      </template>
      <template v-else-if="section === 'roles'">
        <el-table-column prop="label" label="角色" width="130" />
        <el-table-column label="权限" min-width="260">
          <template #default="{ row }">
            <div class="permission-tags">
              <el-tag v-for="permission in row.permissions" :key="permission" type="info">{{ capabilities[permission] || permission }}</el-tag>
            </div>
          </template>
        </el-table-column>
      </template>
      <template v-else>
        <el-table-column label="时间" min-width="160">
          <template #default="{ row }">{{ time(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column prop="actor" label="操作账号" min-width="105" />
        <el-table-column label="操作" min-width="95">
          <template #default="{ row }">{{ actions[row.action] || row.action }}</template>
        </el-table-column>
        <el-table-column label="对象" min-width="100">
          <template #default="{ row }">{{ types[row.targetType] || row.targetType }} {{ row.targetId }}</template>
        </el-table-column>
        <el-table-column prop="detail" label="详情" min-width="140" show-overflow-tooltip />
      </template>
    </el-table>
    <footer v-if="section !== 'roles'" class="table-footer">
      <span>共 {{ total }} 条记录</span>
      <el-pagination v-model:current-page="page" :page-size="size" :total="total"
        :pager-count="5" layout="prev, pager, next" background @current-change="load" />
    </footer>

    <el-dialog v-model="editor" :title="editing ? '编辑账号' : '新增账号'" width="min(460px, 95vw)"
      :close-on-click-modal="false" @closed="form.password = ''">
      <el-form label-position="top" @submit.prevent="save">
        <el-form-item label="账号" required>
          <el-input v-model="form.username" :disabled="editing" autocomplete="off" maxlength="64" />
        </el-form-item>
        <el-form-item :label="editing ? '新密码（留空保留原密码）' : '初始密码'" :required="!editing">
          <el-input v-model="form.password" type="password" autocomplete="new-password" show-password />
        </el-form-item>
        <el-form-item label="角色" required>
          <el-select v-model="form.role">
            <el-option v-for="(label, role) in roleNames" :key="role" :label="label" :value="role" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="editing" label="启用账号"><el-switch v-model="form.enabled" /></el-form-item>
        <el-button type="primary" native-type="submit" :loading="saving">保存</el-button>
        <el-button @click="editor = false">取消</el-button>
      </el-form>
    </el-dialog>
  </section>
</template>

<style scoped>
.system-panel .toolbar .el-select { width: 140px; }
.permission-tags { display: flex; flex-wrap: wrap; gap: 6px; padding: 3px 0; }
</style>
