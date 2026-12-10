<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDict } from '@/hooks/dict.hook'
import type { SelectOptionItem } from '@/types/global'
import { getMember, listMembers, setMemberRemark, setMemberStatus, type MemberQuery, type WxMember } from './service'

const query = reactive<MemberQuery>({ current: 1, pageSize: 20 })
const rows = ref<WxMember[]>([]), total = ref(0), loading = ref(false), error = ref('')
const options = ref<SelectOptionItem[]>([]), busyId = ref('')
const detail = ref<WxMember>(), detailVisible = ref(false), detailLoading = ref(false)
const remarkTarget = ref<WxMember>(), remark = ref(''), saving = ref(false)
const { getDictOptions, getDictLabel } = useDict()
async function load() {
  loading.value = true; error.value = ''
  try { const res = await listMembers(query); rows.value = res.data.list; total.value = res.data.total }
  catch { error.value = '会员列表加载失败，请重试' }
  finally { loading.value = false }
}
function search() { query.current = 1; void load() }
async function showDetail(row: WxMember) {
  detail.value = undefined; detailVisible.value = true; detailLoading.value = true
  try { detail.value = (await getMember(row.id)).data }
  finally { detailLoading.value = false }
}
async function changeStatus(row: WxMember) {
  try { await ElMessageBox.confirm(row.status === '0' ? '停用后将撤销该会员全部登录会话，确认停用？' : '确认启用该会员？', '会员状态', { type: 'warning' }) }
  catch { return }
  busyId.value = row.id
  try { await setMemberStatus(row.id, row.status === '0' ? '1' : '0'); ElMessage.success('状态已更新'); await load() }
  finally { busyId.value = '' }
}
function editRemark(row: WxMember) { remarkTarget.value = row; remark.value = row.remark ?? '' }
async function saveRemark() {
  if (saving.value || !remarkTarget.value) return
  saving.value = true
  try { await setMemberRemark(remarkTarget.value.id, remark.value); remarkTarget.value = undefined; ElMessage.success('备注已更新'); await load() }
  finally { saving.value = false }
}
onMounted(async () => { await Promise.all([load(), getDictOptions('enableStatus').then((data) => { options.value = data })]) })
</script>

<template>
  <el-card>
    <template #header>小程序会员</template>
    <el-form class="filters" inline @submit.prevent="search">
      <el-form-item label="会员编号"><el-input v-model="query.id" clearable maxlength="36" /></el-form-item>
      <el-form-item label="昵称"><el-input v-model="query.nickName" clearable maxlength="30" /></el-form-item>
      <el-form-item label="状态"><el-select v-model="query.status" class="select" clearable filterable><el-option v-for="item in options" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
      <el-form-item><el-button v-auth="'wx:user:list'" type="primary" native-type="submit" :loading="loading">查询</el-button></el-form-item>
    </el-form>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table v-loading="loading" :data="rows" border empty-text="暂无会员">
      <el-table-column label="头像" width="70"><template #default="{ row }"><el-avatar :src="row.avatarFile?.url">{{ row.nickName?.charAt(0) }}</el-avatar></template></el-table-column>
      <el-table-column prop="id" label="会员编号" min-width="210" />
      <el-table-column prop="nickName" label="昵称" min-width="120" />
      <el-table-column label="状态" width="100"><template #default="{ row }">{{ getDictLabel(options, row.status) || row.status }}</template></el-table-column>
      <el-table-column prop="createdAt" label="注册时间" min-width="180" />
      <el-table-column prop="lastLoginAt" label="最近登录" min-width="180" />
      <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip />
      <el-table-column label="操作" width="200"><template #default="{ row }">
        <el-button v-auth="'wx:user:detail'" link type="primary" @click="showDetail(row)">详情</el-button>
        <el-switch v-auth="'wx:user:status'" :model-value="row.status === '0'" :loading="busyId === row.id" :disabled="!!busyId" aria-label="启用会员" @change="changeStatus(row)" />
        <el-button v-auth="'wx:user:update'" link type="primary" @click="editRemark(row)">备注</el-button>
      </template></el-table-column>
    </el-table>
    <el-pagination v-model:current-page="query.current" v-model:page-size="query.pageSize" class="pagination" :total="total" :page-sizes="[10, 20, 50]" layout="total, sizes, prev, pager, next" @current-change="load" @size-change="search" />
    <el-dialog v-model="detailVisible" title="会员详情" width="600px">
      <div v-loading="detailLoading"><el-descriptions v-if="detail" :column="1" border>
        <el-descriptions-item label="会员编号">{{ detail.id }}</el-descriptions-item><el-descriptions-item label="昵称">{{ detail.nickName }}</el-descriptions-item>
        <el-descriptions-item label="状态">{{ getDictLabel(options, detail.status) || detail.status }}</el-descriptions-item><el-descriptions-item label="注册时间">{{ detail.createdAt }}</el-descriptions-item>
        <el-descriptions-item label="最近登录">{{ detail.lastLoginAt }}</el-descriptions-item><el-descriptions-item label="备注">{{ detail.remark || '-' }}</el-descriptions-item>
      </el-descriptions><el-empty v-else-if="!detailLoading" description="详情加载失败，请关闭后重试" /></div>
    </el-dialog>
    <el-dialog :model-value="!!remarkTarget" title="编辑会员备注" width="520px" :close-on-click-modal="!saving" :show-close="!saving" @close="remarkTarget = undefined">
      <el-input v-model="remark" type="textarea" :rows="5" maxlength="500" show-word-limit clearable :disabled="saving" />
      <template #footer><el-button :disabled="saving" @click="remarkTarget = undefined">取消</el-button><el-button v-auth="'wx:user:update'" type="primary" :loading="saving" @click="saveRemark">保存</el-button></template>
    </el-dialog>
  </el-card>
</template>
<style scoped>.select { width: 150px; }.pagination { margin-top: 16px; justify-content: flex-end; }</style>
