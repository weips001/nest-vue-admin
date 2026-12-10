<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { ref, computed } from 'vue'
import { storeToRefs } from 'pinia'
import AppCard from '../../components/AppCard.vue'
import { useSessionStore } from '../../stores/session'
import { request } from '../../services/request'
import { getHome, showError } from '../../services/auth'
import { mockEnabled, requireLogin } from '../../services/navigation'
import { createOrderKey } from '../../services/payment'
import type { Product, PaymentOrder } from '../../services/payment'
const { accessToken } = storeToRefs(useSessionStore()),
  product = ref<Product>(),
  loading = ref(false),
  busy = ref(false),
  error = ref(''),
  paymentMode = ref(''),
  key = ref(createOrderKey())
const allowed = computed(
  () =>
    product.value?.enabled &&
    product.value.provider !== 'disabled' &&
    (product.value.provider !== 'mock' ||
      mockEnabled(
        paymentMode.value,
        import.meta.env.DEV,
        import.meta.env.VITE_ENABLE_MOCK,
      )),
)
async function load() {
  if (!accessToken.value) {
    requireLogin('/pages/payment/index')
    return
  }
  loading.value = true
  error.value = ''
  try {
    const [p, h] = await Promise.all([
      request<Product>('/wx/payments/product'),
      getHome(),
    ])
    product.value = p
    paymentMode.value = h.paymentMode
  } catch (e) {
    error.value = '加载支付配置失败，请重试'
    showError(e)
  } finally {
    loading.value = false
  }
}
onShow(load)
function openOrders() {
  uni.navigateTo({ url: '/pages/payment/orders' })
}
async function create() {
  if (busy.value || !allowed.value) return
  busy.value = true
  try {
    const order = await request<PaymentOrder>('/wx/payments', {
      method: 'POST',
      data: { productCode: 'template-demo' },
      headers: { 'Idempotency-Key': key.value },
    })
    uni.navigateTo({
      url: `/pages/payment/detail?id=${encodeURIComponent(order.id)}`,
      success: () => {
        key.value = createOrderKey()
      },
    })
  } catch (e) {
    showError(e)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <view class="page-shell stack">
    <AppCard>
      <view class="heading">支付演示</view>
      <view class="body-copy mt-3">
        体验发起支付、查询支付结果与查看退款进度。
      </view>
      <view v-if="loading" class="body-copy mt-4">正在加载…</view>
      <view v-if="product" class="mt-6">
        <wd-tag :type="product.provider === 'mock' ? 'warning' : 'primary'">
          {{
            product.provider === 'mock'
              ? '演示支付 · 无真实资金'
              : product.provider === 'wechat'
                ? '真实微信支付'
                : '支付未启用'
          }}
        </wd-tag>
        <view class="subheading mt-6">{{ product.subject }}</view>
        <view class="amount my-4">
          ¥{{ (product.amountCents / 100).toFixed(2) }}
        </view>
        <view v-if="product.provider === 'mock'" class="warning mb-4">
          演示环境，不产生真实交易。你可以选择模拟结果。
        </view>
        <view v-if="!allowed" class="body-copy mb-4">
          当前环境暂不支持发起支付。
        </view>
        <wd-button
          block
          :disabled="!allowed || busy"
          :loading="busy"
          @click="create"
        >
          创建支付单
        </wd-button>
      </view>
      <view v-if="error" class="error mt-4">
        {{ error }}
        <wd-button plain size="small" @click="load">重试</wd-button>
      </view>
    </AppCard>
    <wd-button block plain @click="openOrders()">查看支付记录</wd-button>
  </view>
</template>
