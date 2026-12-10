<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { ref } from 'vue'
import AppCard from '../../components/AppCard.vue'
import { getHome, showError } from '../../services/auth'
import type { HomeCapabilities } from '../../services/auth'
const home = ref<HomeCapabilities>(),
  loading = ref(false),
  error = ref('')
async function load() {
  loading.value = true
  error.value = ''
  try {
    home.value = await getHome()
  } catch (e) {
    error.value = '首页暂时无法加载，请重试'
    showError(e)
  } finally {
    loading.value = false
  }
}
onShow(load)
function openMy() {
  uni.switchTab({ url: '/pages/my/index' })
}
</script>
<template>
  <view class="page-shell stack">
    <AppCard>
      <view class="i-carbon-home text-primary text-12 mb-4" />
      <view class="heading">{{ home?.title || '欢迎使用小程序模板' }}</view>
      <view class="body-copy mt-4">
        {{ home?.description || '从这里开始，连接你的用户与服务。' }}
      </view>
    </AppCard>
    <view v-if="loading" class="body-copy">正在加载…</view>
    <view v-if="error" class="error">
      {{ error }}
      <wd-button size="small" plain @click="load">重试</wd-button>
    </view>
    <AppCard>
      <view class="subheading mb-3">开始体验</view>
      <view class="body-copy mb-4">
        登录后可以管理个人资料，体验支付与订单查询。
      </view>
      <wd-button block @click="openMy">进入我的</wd-button>
    </AppCard>
  </view>
</template>
