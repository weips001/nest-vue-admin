<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import AppCard from '../../components/AppCard.vue'
import { useSessionStore } from '../../stores/session'
import type { WxUser } from '../../stores/session'
import { request } from '../../services/request'
import { requireLogin } from '../../services/navigation'
import { showError } from '../../services/auth'
const session = useSessionStore(),
  { user, accessToken } = storeToRefs(session),
  nickName = ref(''),
  avatarUrl = ref(''),
  avatarFileId = ref<string>(),
  busy = ref(false),
  uploading = ref(false)
onShow(() => {
  if (!accessToken.value) {
    requireLogin('/pages/my/profile')
    return
  }
  nickName.value = user.value?.nickName || ''
  avatarUrl.value = user.value?.avatarUrl || ''
})
async function avatar(event: { detail: { avatarUrl: string } }) {
  if (uploading.value || busy.value) return
  uploading.value = true
  const epoch = session.epoch
  try {
    const value = await request<{ fileId: string; url: string }>(
      '/wx/files/avatar',
      { method: 'POST', filePath: event.detail.avatarUrl },
    )
    if (session.epoch !== epoch) return
    avatarFileId.value = value.fileId
    avatarUrl.value = value.url
  } catch (e) {
    showError(e)
  } finally {
    uploading.value = false
  }
}
async function save() {
  if (busy.value || uploading.value) return
  const name = nickName.value.trim()
  if (!name || name.length > 30) {
    showError(new Error('昵称长度需为 1–30 个字符'))
    return
  }
  busy.value = true
  const epoch = session.epoch
  try {
    const value = await request<WxUser>('/wx/users/me', {
      method: 'PUT',
      data: {
        nickName: name,
        ...(avatarFileId.value ? { avatarFileId: avatarFileId.value } : {}),
      },
    })
    session.updateUser(value, epoch)
    uni.showToast({ title: '资料已保存', icon: 'success' })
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
      <view class="flex items-center gap-4 mb-6">
        <image
          class="avatar"
          :src="avatarUrl || '/static/images/default-avatar.png'"
          mode="aspectFill"
        />
        <button
          open-type="chooseAvatar"
          :disabled="uploading || busy"
          @chooseavatar="avatar"
        >
          {{ uploading ? '正在上传…' : '选择头像' }}
        </button>
      </view>
      <wd-input
        v-model="nickName"
        label="昵称"
        placeholder="请输入昵称"
        :maxlength="30"
        show-word-limit
        clearable
      />
      <view class="body-copy mt-4">
        头像由你主动选择，保存后更新到个人资料。
      </view>
    </AppCard>
    <wd-button
      block
      :loading="busy"
      :disabled="busy || uploading"
      @click="save"
    >
      保存资料
    </wd-button>
  </view>
</template>
