import { defineStore } from 'pinia'
import { ref } from 'vue'
export interface WxUser {
  id: string
  nickName: string
  avatarUrl?: string
  status: string
  createdAt?: string
}
export interface SessionData {
  accessToken: string
  refreshToken: string
  user: WxUser
}
const storageKey = 'wx-template-session-v1'
export const useSessionStore = defineStore('wx-session', () => {
  const accessToken = ref(''),
    refreshToken = ref(''),
    user = ref<WxUser | null>(null),
    epoch = ref(0)
  function persist() {
    uni.setStorageSync(storageKey, {
      accessToken: accessToken.value,
      refreshToken: refreshToken.value,
      user: user.value,
    })
  }
  function establish(
    data: SessionData,
    expectedEpoch = epoch.value,
    rotation = false,
  ) {
    if (expectedEpoch !== epoch.value) return false
    if (!data?.accessToken || !data.refreshToken || !data.user?.id)
      throw new Error('无效的登录响应')
    // New logins invalidate in-flight work; refresh rotation keeps its own epoch.
    if (!rotation) epoch.value++
    accessToken.value = data.accessToken
    refreshToken.value = data.refreshToken
    user.value = data.user
    persist()
    return true
  }
  function clear() {
    epoch.value++
    accessToken.value = ''
    refreshToken.value = ''
    user.value = null
    uni.removeStorageSync(storageKey)
  }
  function restore() {
    const data = uni.getStorageSync(storageKey)
    if (!data) return
    try {
      establish(data)
    } catch {
      clear()
    }
  }
  function updateUser(value: WxUser, expectedEpoch = epoch.value) {
    if (epoch.value === expectedEpoch && accessToken.value) {
      user.value = value
      persist()
    }
  }
  return {
    accessToken,
    refreshToken,
    user,
    epoch,
    establish,
    clear,
    restore,
    updateUser,
  }
})
