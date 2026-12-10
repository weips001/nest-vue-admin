import { defineManifestConfig } from '@uni-helper/vite-plugin-uni-manifest'
import { loadEnv } from 'vite'
const env = loadEnv(process.env.NODE_ENV || 'development', './env')
export default defineManifestConfig({
  name: '小程序模板',
  appid: '',
  description: '独立微信小程序模板',
  versionName: '0.1.0',
  versionCode: '100',
  transformPx: false,
  locale: 'zh-Hans',
  'mp-weixin': {
    appid: process.env.VITE_WX_APPID || env.VITE_WX_APPID || '',
    setting: { urlCheck: true, es6: true, minified: true },
    usingComponents: true,
  },
  uniStatistics: { enable: false },
  vueVersion: '3',
})
