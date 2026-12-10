<script setup lang="ts">
import { onLoad } from '@dcloudio/uni-app'
import { ref, computed } from 'vue'
import AppCard from '../../components/AppCard.vue'
import { getHome, login, showError } from '../../services/auth'
import {
  safeRedirect,
  finishLogin,
  mockEnabled,
} from '../../services/navigation'
const redirect = ref('/pages/my/index'),
  busy = ref(false),
  authMode = ref(''),
  capabilityError = ref(false)
const canMock = computed(() =>
  mockEnabled(
    authMode.value,
    import.meta.env.DEV,
    import.meta.env.VITE_ENABLE_MOCK,
  ),
)
async function load() {
  capabilityError.value = false
  try {
    authMode.value = (await getHome()).authMode
  } catch (e) {
    capabilityError.value = true
    showError(e)
  }
}
onLoad((query) => {
  redirect.value = safeRedirect(query?.redirect)
  void load()
})
async function submit(mock = false) {
  if (busy.value) return
  busy.value = true
  try {
    await login(mock)
    finishLogin(redirect.value)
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
      <view class="heading">欢迎回来</view>
      <view class="body-copy mt-4 mb-8">
        使用微信身份登录，昵称和头像由你主动设置。
      </view>
      <wd-button block :loading="busy" :disabled="busy" @click="submit(false)">
        微信登录
      </wd-button>
      <view v-if="canMock" class="mt-6">
        <view class="warning mb-4">演示环境，不产生真实交易</view>
        <wd-button block plain :disabled="busy" @click="submit(true)">
          演示身份登录
        </wd-button>
      </view>
      <view v-if="capabilityError" class="mt-4">
        <wd-button plain size="small" @click="load">重新获取服务能力</wd-button>
      </view>
    </AppCard>
  </view>
</template>
