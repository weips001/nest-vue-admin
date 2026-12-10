<script setup lang="ts">
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import AppCard from '../../components/AppCard.vue'
import { request } from '../../services/request'
import { useSessionStore } from '../../stores/session'
import { getHome, showError } from '../../services/auth'
import { mockEnabled, requireLogin } from '../../services/navigation'
import {
  createPaymentPoller,
  paymentLabel,
  isPaymentInFlight,
  canRetryPayment,
} from '../../services/payment'
import type { PaymentOrder } from '../../services/payment'
const { accessToken } = storeToRefs(useSessionStore()),
  id = ref(''),
  order = ref<PaymentOrder>(),
  busy = ref(false),
  loading = ref(false),
  error = ref(''),
  hint = ref(''),
  paymentMode = ref('')
let visible = false,
  generation = 0
const canMock = computed(
  () =>
    order.value?.provider === 'mock' &&
    mockEnabled(
      paymentMode.value,
      import.meta.env.DEV,
      import.meta.env.VITE_ENABLE_MOCK,
    ),
)
const payable = computed(
  () =>
    order.value && canRetryPayment(order.value.status) && !order.value.refund,
)
const sync = () =>
  request<PaymentOrder>(`/wx/payments/${encodeURIComponent(id.value)}/sync`, {
    method: 'POST',
  })
const poll = createPaymentPoller(
  sync,
  (value) => {
    order.value = value
    hint.value =
      value.status === 'PAID'
        ? '服务端已确认支付成功'
        : '结果待确认，可稍后手动刷新'
  },
  (e) => {
    hint.value = '暂未确认支付结果，请手动刷新'
    showError(e)
  },
)
onLoad((query) => {
  id.value =
    typeof query?.id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(query.id)
      ? query.id
      : ''
})
async function load() {
  if (!id.value) {
    error.value = '支付单编号无效'
    return
  }
  if (!accessToken.value) {
    order.value = undefined
    requireLogin(`/pages/payment/detail?id=${id.value}`)
    return
  }
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const [value, home] = await Promise.all([
      request<PaymentOrder>(`/wx/payments/${encodeURIComponent(id.value)}`),
      getHome(),
    ])
    if (!visible || current !== generation) return
    order.value = value
    paymentMode.value = home.paymentMode
    if (isPaymentInFlight(value.status)) poll.start()
  } catch (e) {
    if (current === generation) {
      error.value = '无法加载支付单，请重试'
      showError(e)
    }
  } finally {
    if (current === generation) loading.value = false
  }
}
onShow(() => {
  visible = true
  void load()
})
function hide() {
  visible = false
  generation++
  poll.stop()
  loading.value = false
}
onHide(hide)
onUnload(hide)
async function refresh() {
  if (busy.value || !order.value) return
  busy.value = true
  poll.stop()
  const current = generation
  try {
    const value = await sync()
    if (visible && current === generation) {
      order.value = value
      hint.value =
        value.status === 'PAID' ? '服务端已确认支付成功' : '支付结果已更新'
      if (isPaymentInFlight(value.status)) poll.start()
    }
  } catch (e) {
    showError(e)
  } finally {
    busy.value = false
  }
}
async function pay() {
  if (busy.value || !payable.value) return
  busy.value = true
  hint.value = ''
  poll.stop()
  const current = generation
  try {
    const value = await request<{
      provider: string
      payment?: {
        timeStamp: string
        nonceStr: string
        package: string
        signType: 'RSA'
        paySign: string
      }
    }>(`/wx/payments/${encodeURIComponent(id.value)}/prepay`, {
      method: 'POST',
    })
    if (!visible || current !== generation) return
    if (value.provider === 'mock') {
      hint.value = canMock.value
        ? '请选择下方演示结果，不会产生真实交易'
        : '当前环境未启用演示支付'
      return
    }
    if (value.provider !== 'wechat' || !value.payment)
      throw new Error('服务端未返回可用的支付参数')
    try {
      await new Promise<void>((resolve, reject) =>
        uni.requestPayment({
          provider: 'wxpay',
          ...value.payment,
          success: () => resolve(),
          fail: reject,
        }),
      )
      hint.value = '微信已返回，正在等待服务端确认支付结果'
    } catch (e) {
      const message = (e as { errMsg?: string })?.errMsg || ''
      hint.value = message.includes('cancel')
        ? '你已取消付款，可继续支付或刷新结果'
        : '支付未完成，请刷新结果后重试'
    }
    if (visible) poll.start()
  } catch (e) {
    showError(e)
    hint.value = '支付未发起成功，可使用本支付单重试'
  } finally {
    busy.value = false
  }
}
async function mockResult(result: 'success' | 'cancel' | 'fail' | 'pending') {
  if (!canMock.value || busy.value) return
  busy.value = true
  poll.stop()
  const current = generation
  try {
    await request(`/wx/payments/${encodeURIComponent(id.value)}/mock-result`, {
      method: 'POST',
      data: { result },
    })
    const value = await sync()
    if (visible && current === generation) {
      order.value = value
      hint.value =
        result === 'cancel'
          ? '已模拟取消，订单状态由服务端确认'
          : result === 'pending'
            ? '演示结果待确认，可稍后刷新'
            : '演示结果已由服务端确认'
      if (isPaymentInFlight(value.status)) poll.start()
    }
  } catch (e) {
    showError(e)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <view class="page-shell stack">
    <view v-if="loading" class="body-copy">正在加载支付单…</view>
    <view v-if="error" class="error">
      {{ error }}
      <wd-button plain size="small" @click="load">重试</wd-button>
    </view>
    <AppCard v-if="order">
      <wd-tag :type="order.provider === 'mock' ? 'warning' : 'primary'">
        {{
          order.provider === 'mock' ? '演示支付 · 无真实资金' : '真实微信支付'
        }}
      </wd-tag>
      <view class="heading mt-5">{{ paymentLabel(order) }}</view>
      <view class="body-copy mt-3">{{ order.subject }}</view>
      <view class="amount my-5">
        ¥{{ (order.amountCents / 100).toFixed(2) }}
      </view>
      <view class="detail-row">
        <text>订单号</text>
        <text>{{ order.outTradeNo }}</text>
      </view>
      <view v-if="order.refund" class="detail-row">
        <text>退款状态</text>
        <text>{{ order.refund.status }}</text>
      </view>
      <view v-if="order.refund?.amountCents" class="detail-row">
        <text>退款金额</text>
        <text>¥{{ (order.refund.amountCents / 100).toFixed(2) }}</text>
      </view>
      <view v-if="hint" class="body-copy my-4">{{ hint }}</view>
      <view v-if="order.status !== 'PAID'" class="body-copy mb-4">
        支付结果以服务端确认为准。取消付款不会直接关闭支付单。
      </view>
      <wd-button
        v-if="payable && order.provider === 'wechat'"
        block
        :loading="busy"
        :disabled="busy"
        @click="pay"
      >
        继续微信支付
      </wd-button>
      <view class="mt-4">
        <wd-button block plain :disabled="busy" @click="refresh">
          刷新支付与退款状态
        </wd-button>
      </view>
    </AppCard>
    <AppCard v-if="canMock && payable">
      <view class="subheading mb-3">选择演示结果</view>
      <view class="warning mb-5">
        演示环境，不产生真实交易。以下按钮仅模拟服务端支付渠道结果。
      </view>
      <view class="flex flex-wrap gap-3">
        <wd-button :disabled="busy" @click="mockResult('success')">
          模拟成功
        </wd-button>
        <wd-button plain :disabled="busy" @click="mockResult('cancel')">
          模拟取消
        </wd-button>
        <wd-button plain :disabled="busy" @click="mockResult('fail')">
          模拟失败
        </wd-button>
        <wd-button plain :disabled="busy" @click="mockResult('pending')">
          结果待确认
        </wd-button>
      </view>
    </AppCard>
  </view>
</template>
