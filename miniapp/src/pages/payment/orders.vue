<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { storeToRefs } from 'pinia'
import dayjs from 'dayjs'
import AppCard from '../../components/AppCard.vue'
import EmptyState from '../../components/EmptyState.vue'
import { request } from '../../services/request'
import { showError } from '../../services/auth'
import { useSessionStore } from '../../stores/session'
import { requireLogin } from '../../services/navigation'
import { paymentLabel } from '../../services/payment'
import type { PaymentOrder } from '../../services/payment'
const { accessToken } = storeToRefs(useSessionStore()),
  paging = ref<any>(),
  list = ref<PaymentOrder[]>([])
async function query(current: number, pageSize: number) {
  if (!accessToken.value) {
    list.value = []
    paging.value?.complete([])
    requireLogin('/pages/payment/orders')
    return
  }
  try {
    const result = await request<{ list: PaymentOrder[]; total: number }>(
      `/wx/payments?current=${current}&pageSize=${pageSize}`,
    )
    paging.value?.completeByTotal(result.list, result.total)
  } catch (e) {
    paging.value?.complete(false)
    showError(e)
  }
}
onShow(() => {
  if (!accessToken.value) list.value = []
  paging.value?.reload()
})
function openOrder(id: string) {
  uni.navigateTo({ url: `/pages/payment/detail?id=${encodeURIComponent(id)}` })
}
</script>
<template>
  <z-paging ref="paging" v-model="list" @query="query">
    <view class="page-shell stack">
      <AppCard v-for="order in list" :key="order.id">
        <view @click="openOrder(order.id)">
          <view class="flex justify-between gap-3">
            <view class="subheading">{{ order.subject }}</view>
            <wd-tag :type="order.provider === 'mock' ? 'warning' : 'primary'">
              {{ order.provider === 'mock' ? '演示' : '微信' }}
            </wd-tag>
          </view>
          <view class="amount my-3">
            ¥{{ (order.amountCents / 100).toFixed(2) }}
          </view>
          <view class="body-copy">{{ paymentLabel(order) }}</view>
          <view class="body-copy">
            {{
              order.createdAt
                ? dayjs(order.createdAt).format('YYYY-MM-DD HH:mm')
                : order.outTradeNo
            }}
          </view>
        </view>
      </AppCard>
      <EmptyState v-if="!list.length" text="暂无支付记录，下拉刷新可重试" />
    </view>
  </z-paging>
</template>
