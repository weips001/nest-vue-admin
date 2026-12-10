<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { storeToRefs } from 'pinia'
import { ref } from 'vue'
import AppCard from '../../components/AppCard.vue'
import { useSessionStore } from '../../stores/session'
import type { WxUser } from '../../stores/session'
import { request } from '../../services/request'
import { logout, showError } from '../../services/auth'
import { requireLogin } from '../../services/navigation'
const session = useSessionStore(),
  { user, accessToken } = storeToRefs(session),
  busy = ref(false)
onShow(async () => {
  if (!accessToken.value) return
  const epoch = session.epoch
  try {
    session.updateUser(await request<WxUser>('/wx/users/me'), epoch)
  } catch (e) {
    showError(e)
  }
})
function open(url: string) {
  if (!accessToken.value) {
    requireLogin(url)
    return
  }
  uni.navigateTo({ url })
}
async function leave() {
  if (busy.value) return
  busy.value = true
  try {
    await logout()
  } catch {
    uni.showToast({
      title: '已退出本机；服务端会话将在到期后失效',
      icon: 'none',
    })
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <view class="page-shell stack">
    <AppCard>
      <view class="flex items-center gap-4">
        <image
          class="avatar"
          :src="user?.avatarUrl || '/static/images/default-avatar.png'"
          mode="aspectFill"
        />
        <view>
          <view class="subheading">{{ user?.nickName || '尚未登录' }}</view>
          <view class="body-copy mt-2">
            {{ user ? `ID：${user.id}` : '登录后管理个人资料' }}
          </view>
        </view>
      </view>
      <view class="mt-6">
        <wd-button
          v-if="!accessToken"
          block
          @click="requireLogin('/pages/my/index')"
        >
          立即登录
        </wd-button>
        <wd-button v-else plain block @click="open('/pages/my/profile')">
          编辑资料
        </wd-button>
      </view>
    </AppCard>
    <wd-cell-group border>
      <wd-cell title="支付演示" is-link @click="open('/pages/payment/index')" />
      <wd-cell
        title="我的支付记录"
        is-link
        @click="open('/pages/payment/orders')"
      />
    </wd-cell-group>
    <wd-button v-if="accessToken" block plain :loading="busy" @click="leave">
      退出登录
    </wd-button>
  </view>
</template>
