import path from 'node:path'
import UniPlugin from '@dcloudio/vite-plugin-uni'
import UniComponents from '@uni-helper/vite-plugin-uni-components'
import UniManifest from '@uni-helper/vite-plugin-uni-manifest'
import UniPages from '@uni-helper/vite-plugin-uni-pages'
import UnoCSS from 'unocss/vite'
import AutoImport from 'unplugin-auto-import/vite'
import { defineConfig, loadEnv } from 'vite'
import ViteRestart from 'vite-plugin-restart'
import { WotResolver } from './wot-ui-resolver'

const Uni = (UniPlugin as any).default ?? UniPlugin

export default defineConfig(({ mode }) => {
  if (process.env.UNI_PLATFORM === 'mp-weixin' || process.argv.includes('mp-weixin')) {
    process.env.CHOKIDAR_USEPOLLING ??= '1'
  }

  const envDir = path.resolve(process.cwd(), 'env')
  const env = loadEnv(mode, envDir)
  const {
    VITE_APP_PORT = '9000',
    VITE_APP_PUBLIC_BASE = '/',
    VITE_APP_PROXY_ENABLE = 'false',
    VITE_APP_PROXY_PREFIX = '/fg-api',
    VITE_SERVER_BASEURL = '',
    VITE_DELETE_CONSOLE = 'false',
  } = env

  return {
    envDir: './env',
    base: VITE_APP_PUBLIC_BASE,
    plugins: [
      UniManifest(),
      UniComponents({
        extensions: ['vue'],
        deep: true,
        directoryAsNamespace: false,
        dts: 'src/types/components.d.ts',
        resolvers: [WotResolver()],
      }),
      UniPages({
        exclude: ['**/components/**/**.*', '**/sections/**/**.*'],
        homePage: 'pages/home/index',
        dts: 'src/types/uni-pages.d.ts',
      }),
      Uni(),
      UnoCSS(),
      AutoImport({
        imports: ['vue', 'uni-app'],
        dts: 'src/types/auto-import.d.ts',
        dirs: ['src/hooks'],
        vueTemplate: true,
      }),
      ViteRestart({
        restart: ['vite.config.ts', 'pages.config.ts', 'manifest.config.ts'],
      }),
    ],
    define: {
      __VITE_APP_PROXY__: JSON.stringify(VITE_APP_PROXY_ENABLE),
    },
    resolve: {
      alias: {
        '@': path.join(process.cwd(), './src'),
        '@img': path.join(process.cwd(), './src/static/images'),
      },
    },
    server: {
      host: '0.0.0.0',
      hmr: true,
      port: Number.parseInt(VITE_APP_PORT, 10),
      proxy: JSON.parse(VITE_APP_PROXY_ENABLE)
        ? {
            [VITE_APP_PROXY_PREFIX]: {
              target: VITE_SERVER_BASEURL,
              changeOrigin: true,
              rewrite: requestPath =>
                requestPath.replace(new RegExp(`^${VITE_APP_PROXY_PREFIX}`), ''),
            },
          }
        : undefined,
    },
    esbuild: {
      drop: VITE_DELETE_CONSOLE === 'true' ? ['console', 'debugger'] : [],
    },
    build: {
      sourcemap: false,
      target: 'es6',
      minify: mode === 'development' ? false : 'esbuild',
    },
  }
})
