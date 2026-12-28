import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { redact } from '@tanstack/redact/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { PluginOption } from 'vite'

// import oxlintPlugin from 'vite-plugin-oxlint'

// import { visualizer } from "rollup-plugin-visualizer";

// https://vitejs.dev/config/
export default defineConfig(({ command }) => {
  const baseConfig = {
    plugins: [
      // Must run before the React plugin: it generates src/routeTree.gen.ts
      // and splits each route component into its own chunk.
      tanstackRouter({ target: 'react', autoCodeSplitting: true }),
      viteReact({
        babel: {
          plugins: [
            ['@babel/plugin-proposal-decorators', { legacy: true }],
            'babel-plugin-react-compiler',
          ],
        },
      }),
      redact(),
      tailwindcss(),
      // oxlintPlugin({
      //   params: '--deny-warnings --quiet',
      // }),
      // visualizer({
      // 	open: true,
      // 	gzipSize: true,
      // 	filename: "stats.html",
      // }) as PluginOption,
    ] as PluginOption[],
    build: {
      minify: true, // 禁用压缩，减少内存使用
      target: 'esnext',
      chunkSizeWarningLimit: 1000, // 增加警告的 chunk 大小限制
      outDir: '../fc-back/webpage',
      emptyOutDir: true,
      rolldownOptions: {
        output: {
          advancedChunks: {
            groups: [
              {
                name: 'vendor',
                priority: 30,
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler|@tanstack[\\/](react-router|router-core|history|react-query|query-core|react-store|store))[\\/]/,
              },
              {
                name: 'ui-core',
                priority: 20,
                test: /[\\/]src[\\/]components[\\/]ui[\\/](button|card|input|label|separator)\.[jt]sx?$/,
              },
              {
                name: 'dashboard-ui',
                priority: 15,
                test: /[\\/]src[\\/]components[\\/]ui[\\/](badge|panel|panel-parts|skeleton|table|avatar|spinner|empty|scroll-area|input-group|breadcrumb|button-group)\.[jt]sx?$/,
              },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': resolve(__dirname, './src'),
        '@server': resolve(__dirname, '../fc-back'),
      },
    },
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
    base: '/',
  }

  if (command === 'serve') {
    // Development config - no native plugin
    return {
      ...baseConfig,
      experimental: {
        enableNativePlugin: 'resolver',
      },
    }
  } else {
    // Build config - enable native plugin
    return {
      ...baseConfig,
      experimental: {
        enableNativePlugin: true,
      },
    }
  }
})
