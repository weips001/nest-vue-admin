<script setup lang="ts">
import { onLaunch } from '@dcloudio/uni-app'
import { useSessionStore } from './stores/session'
onLaunch(() => useSessionStore().restore())
</script>
<style lang="scss">
@import '@/styles/theme.scss';
@import '@/styles/wot.scss';
.stack > view,
.stack > button,
.stack > .wd-button {
  margin-bottom: 24rpx;
}
.heading {
  font-size: 42rpx;
  font-weight: 700;
  line-height: 1.5;
}
.subheading {
  font-size: 32rpx;
  font-weight: 600;
}
.body-copy {
  line-height: 1.8;
  color: #63746f;
  font-size: 28rpx;
}
.avatar {
  width: 112rpx;
  height: 112rpx;
  border-radius: 50%;
  background: #dbe5df;
}
.amount {
  font-size: 52rpx;
  font-weight: 700;
  color: #2f5f53;
}
.warning {
  color: #b7791f;
  line-height: 1.7;
  font-size: 26rpx;
}
.error {
  color: #dc2626;
  line-height: 1.7;
  font-size: 26rpx;
}
.detail-row {
  display: flex;
  justify-content: space-between;
  gap: 24rpx;
  padding: 18rpx 0;
  word-break: break-all;
}
</style>
