<script setup lang="ts">
defineProps({
  text: { type: String, default: '暂无数据' },
})
</script>

<template>
  <view class="empty-state">
    <wd-icon name="info-circle" size="44rpx" color="#94a3b8" />
    <text>{{ text }}</text>
  </view>
</template>

<style scoped lang="scss">
.empty-state {
  min-height: 220rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16rpx;
  color: #94a3b8;
  font-size: 26rpx;
}
</style>
