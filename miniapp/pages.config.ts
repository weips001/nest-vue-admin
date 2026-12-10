import { defineUniPages } from '@uni-helper/vite-plugin-uni-pages'
export default defineUniPages({
  globalStyle: {
    navigationBarTitleText: '小程序模板',
    navigationBarBackgroundColor: '#fbfdf8',
    navigationBarTextStyle: 'black',
    backgroundColor: '#eef3ef',
  },
  easycom: {
    autoscan: true,
    custom: {
      '^wd-(.*)': '@wot-ui/ui/components/wd-$1/wd-$1.vue',
      '^(?!z-paging-refresh|z-paging-load-more)z-paging(.*)':
        'z-paging/components/z-paging$1/z-paging$1.vue',
    },
  },
  pages: [
    {
      path: 'pages/home/index',
      type: 'home',
      style: { navigationBarTitleText: '首页' },
    },
    { path: 'pages/auth/login', style: { navigationBarTitleText: '登录' } },
    { path: 'pages/my/index', style: { navigationBarTitleText: '我的' } },
    { path: 'pages/my/profile', style: { navigationBarTitleText: '编辑资料' } },
    {
      path: 'pages/payment/index',
      style: { navigationBarTitleText: '支付演示' },
    },
    {
      path: 'pages/payment/orders',
      style: { navigationBarTitleText: '我的支付记录' },
    },
    {
      path: 'pages/payment/detail',
      style: { navigationBarTitleText: '支付详情' },
    },
  ],
  tabBar: {
    color: '#63746f',
    selectedColor: '#2f5f53',
    backgroundColor: '#fbfdf8',
    borderStyle: 'white',
    list: [
      {
        pagePath: 'pages/home/index',
        text: '首页',
        iconPath: 'static/icon/tabbar/home.png',
        selectedIconPath: 'static/icon/tabbar/home2.png',
      },
      {
        pagePath: 'pages/my/index',
        text: '我的',
        iconPath: 'static/icon/tabbar/my.png',
        selectedIconPath: 'static/icon/tabbar/my2.png',
      },
    ],
  },
})
