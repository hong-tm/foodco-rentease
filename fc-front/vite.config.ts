import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { redact } from '@tanstack/redact/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { PluginOption } from 'vite'

export default defineConfig(({ command }) => {
  const baseConfig = {
    plugins: [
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
    ] as PluginOption[],
    build: {
      minify: true,
      manifest: true,
      target: 'esnext',
      chunkSizeWarningLimit: 1000,
      outDir: '../fc-back/webpage',
      emptyOutDir: true,
      rolldownOptions: {
        output: {
          advancedChunks: {
            groups: [
              {
                name: 'vendor-core',
                test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler|@tanstack[\\/]react-router|@tanstack[\\/]router-core|@tanstack[\\/]react-query|@tanstack[\\/]query-core|@tanstack[\\/]redact|better-auth|@better-fetch|hono)[\\/]/,
                priority: 30,
              },
              {
                name: 'app-api',
                test: /[\\/]src[\\/](?:api|lib)[\\/]/,
                minShareCount: 2,
                priority: 22,
              },
              {
                name: 'date-utils',
                test: /[\\/]node_modules[\\/]date-fns[\\/]/,
                minShareCount: 2,
                priority: 20,
              },
              {
                name: 'icons-common',
                test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
                minShareCount: 2,
                priority: 18,
              },
              {
                name: 'ui-core',
                test: /[\\/]src[\\/]components[\\/](?:ui[\\/](?:button|badge|card|input|label|separator|skeleton|panel|panel-parts|avatar|sidebar|tooltip|tabs|toast|table|item|spinner|dropdown-menu)\.tsx|theme-provider\.tsx|mode-toggle\.tsx|rentease-mark\.tsx|route-error\.tsx)/,
                minShareCount: 2,
                priority: 15,
              },
              {
                name: 'dashboard-shared',
                test: /[\\/]src[\\/](?:hooks[\\/]use-mobile\.ts|pages[\\/]dashboard[\\/](?:components[\\/](?:PageHeader|StallFloorPlan|StallDialog|nav-data|nav-main|nav-secondary|nav-user|breadcrumbs|UserDashboardSidebar|DashboardSkeleton|command-menu)\.tsx|functionPage[\\/]admin[\\/]components[\\/](?:ColumnChart|TenantActionButton)\.tsx))$/,
                minShareCount: 2,
                priority: 12,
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
    return {
      ...baseConfig,
      experimental: {
        enableNativePlugin: 'resolver',
      },
    }
  } else {
    return {
      ...baseConfig,
      experimental: {
        enableNativePlugin: true,
      },
    }
  }
})
