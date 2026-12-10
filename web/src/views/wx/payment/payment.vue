<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useDict } from '@/hooks/dict.hook'
import type { SelectOptionItem } from '@/types/global'
import { getPayment, listPayments, refundPayment, syncPayment, type PaymentQuery, type PaymentRecord } from './service'
import { createRefundAction, formatAmount } from './refund'

const query = reactive<PaymentQuery>({ current: 1, pageSize: 20 })
const rows = ref<PaymentRecord[]>([]), total = ref(0), loading = ref(false), error = ref(''), syncId = ref('')
const detail = ref<PaymentRecord>(), detailVisible = ref(false), detailLoading = ref(false)
const refundTarget = ref<PaymentRecord>(), reason = ref(''), refundError = ref('')
const providers = ref<SelectOptionItem[]>([]), statuses = ref<SelectOptionItem[]>([]), refundStatuses = ref<SelectOptionItem[]>([])
const { getDictOptions, getDictLabel } = useDict()
const refundAction = createRefundAction(async (id, why, key) => (await refundPayment(id, why, key)).data)
const { pending: refundPending } = refundAction
async function load() {
  loading.value = true; error.value = ''
  try { const res = await listPayments(query); rows.value = res.data.list; total.value = res.data.total }
  catch { error.value = '支付记录加载失败，请重试' }
  finally { loading.value = false }
}
function search() { query.current = 1; void load() }
async function showDetail(row: PaymentRecord) {
  detail.value = undefined; detailVisible.value = true; detailLoading.value = true
  try { detail.value = (await getPayment(row.id)).data }
  finally { detailLoading.value = false }
}
async function sync(row: PaymentRecord) {
  syncId.value = row.id
  try { const res = await syncPayment(row.id); if (detail.value?.id === row.id) detail.value = res.data; ElMessage.success('状态已核对'); await load() }
  finally { syncId.value = '' }
}
function openRefund(row: PaymentRecord) { refundTarget.value = row; reason.value = refundAction.retryReason(row.id) ?? ''; refundError.value = '' }
async function submitRefund() {
  if (!refundTarget.value || refundPending.value || !reason.value.trim()) return
  refundError.value = ''
  try {
    const result = await refundAction.submit(refundTarget.value.id, reason.value.trim())
    if (detail.value?.id === result.id) detail.value = result
    if (result.refund?.status === 'SUCCESS') ElMessage.success('退款成功')
    else if (result.refund && ['PENDING', 'PROCESSING'].includes(result.refund.status)) ElMessage.info('退款处理中，请稍后核对状态')
    else ElMessage.warning('退款尚未成功，请查看退款状态并核对')
    refundTarget.value = undefined
    await load()
  } catch (err) { refundError.value = err instanceof Error ? err.message : '退款结果未确认，请核对状态或使用原原因重试' }
}
onMounted(async () => { await Promise.all([load(), getDictOptions('payProvider').then(v => { providers.value = v }), getDictOptions('payStatus').then(v => { statuses.value = v }), getDictOptions('refundStatus').then(v => { refundStatuses.value = v })]) })
</script>
<template>
  <el-card>
    <template #header>小程序支付记录</template>
    <el-form class="filters" inline @submit.prevent="search">
      <el-form-item label="会员编号"><el-input v-model="query.wxUserId" clearable maxlength="36" /></el-form-item><el-form-item label="订单号"><el-input v-model="query.outTradeNo" clearable maxlength="32" /></el-form-item>
      <el-form-item label="渠道"><el-select v-model="query.provider" class="select" clearable filterable><el-option v-for="item in providers" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
      <el-form-item label="支付状态"><el-select v-model="query.status" class="select" clearable filterable><el-option v-for="item in statuses" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
      <el-form-item label="退款状态"><el-select v-model="query.refundStatus" class="select" clearable filterable><el-option v-for="item in refundStatuses" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
      <el-form-item><el-button v-auth="'wx:payment:list'" type="primary" native-type="submit" :loading="loading">查询</el-button></el-form-item>
    </el-form>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table v-loading="loading" :data="rows" border empty-text="暂无支付记录">
      <el-table-column prop="outTradeNo" label="商户订单号" min-width="240" /><el-table-column prop="wxUserId" label="会员编号" min-width="210" /><el-table-column prop="subject" label="商品" min-width="130" />
      <el-table-column label="金额" width="120"><template #default="{ row }">{{ row.currency }} {{ formatAmount(row.amountCents) }}</template></el-table-column>
      <el-table-column label="渠道" width="110"><template #default="{ row }">{{ getDictLabel(providers, row.provider) || row.provider }}</template></el-table-column>
      <el-table-column label="支付状态" width="110"><template #default="{ row }">{{ getDictLabel(statuses, row.status) || row.status }}</template></el-table-column>
      <el-table-column label="退款状态" width="110"><template #default="{ row }">{{ row.refund ? getDictLabel(refundStatuses, row.refund.status) || row.refund.status : '-' }}</template></el-table-column>
      <el-table-column prop="createdAt" label="创建时间" min-width="180" />
      <el-table-column label="操作" width="220" fixed="right"><template #default="{ row }">
        <el-button v-auth="'wx:payment:detail'" link type="primary" @click="showDetail(row)">详情</el-button><el-button v-auth="'wx:payment:sync'" link type="primary" :loading="syncId === row.id" :disabled="!!syncId" @click="sync(row)">核对状态</el-button>
        <el-button v-auth="'wx:payment:refund'" link type="danger" :disabled="row.status !== 'PAID' || !!row.refund || refundPending" @click="openRefund(row)">全额退款</el-button>
      </template></el-table-column>
    </el-table>
    <el-pagination v-model:current-page="query.current" v-model:page-size="query.pageSize" class="pagination" :total="total" :page-sizes="[10, 20, 50]" layout="total, sizes, prev, pager, next" @current-change="load" @size-change="search" />
    <el-dialog v-model="detailVisible" title="支付详情" width="680px"><div v-loading="detailLoading"><el-descriptions v-if="detail" :column="1" border>
      <el-descriptions-item label="订单号">{{ detail.outTradeNo }}</el-descriptions-item><el-descriptions-item label="会员编号">{{ detail.wxUserId }}</el-descriptions-item><el-descriptions-item label="商品">{{ detail.subject }}</el-descriptions-item>
      <el-descriptions-item label="原单金额">{{ detail.currency }} {{ formatAmount(detail.amountCents) }}</el-descriptions-item><el-descriptions-item label="渠道">{{ getDictLabel(providers, detail.provider) || detail.provider }}</el-descriptions-item>
      <el-descriptions-item label="支付状态">{{ getDictLabel(statuses, detail.status) || detail.status }}</el-descriptions-item><el-descriptions-item label="渠道交易号">{{ detail.transactionId || '-' }}</el-descriptions-item><el-descriptions-item label="付款时间">{{ detail.paidAt || '-' }}</el-descriptions-item><el-descriptions-item label="到期时间">{{ detail.expiresAt }}</el-descriptions-item>
      <el-descriptions-item label="退款状态">{{ detail.refund ? getDictLabel(refundStatuses, detail.refund.status) || detail.refund.status : '-' }}</el-descriptions-item><el-descriptions-item label="退款金额">{{ detail.refund ? `${detail.currency} ${formatAmount(detail.refund.amountCents)}` : '-' }}</el-descriptions-item><el-descriptions-item label="退款原因">{{ detail.refund?.reason || '-' }}</el-descriptions-item><el-descriptions-item label="退款完成时间">{{ detail.refund?.refundedAt || '-' }}</el-descriptions-item>
    </el-descriptions><el-empty v-else-if="!detailLoading" description="详情加载失败，请关闭后重试" /></div></el-dialog>
    <el-dialog :model-value="!!refundTarget" title="确认全额退款" width="560px" :close-on-click-modal="!refundPending" :close-on-press-escape="!refundPending" :show-close="!refundPending" @close="refundTarget = undefined">
      <template v-if="refundTarget"><el-alert type="warning" :closable="false" :title="`将按原单金额退还 ${refundTarget.currency} ${formatAmount(refundTarget.amountCents)}，请确认。`" /><p>订单：{{ refundTarget.outTradeNo }}</p>
      <el-input v-model="reason" type="textarea" :rows="3" placeholder="退款原因（必填）" maxlength="80" show-word-limit clearable :disabled="refundPending || !!refundAction.retryReason(refundTarget.id)" />
      <el-alert v-if="refundError" :title="refundError" type="error" :closable="false" /></template>
      <template #footer><el-button :disabled="refundPending" @click="refundTarget = undefined">取消</el-button><el-button v-auth="'wx:payment:refund'" type="danger" :disabled="!reason.trim()" :loading="refundPending" @click="submitRefund">确认全额退款</el-button></template>
    </el-dialog>
  </el-card>
</template>
<style scoped>.select { width: 150px; }.pagination { margin-top: 16px; justify-content: flex-end; }</style>
