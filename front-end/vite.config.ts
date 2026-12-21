import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const appRoot = dirname(fileURLToPath(import.meta.url))
const backEndNodeModules = resolve(appRoot, '../back-end/node_modules')

const adminRoute = (): Plugin => ({
  name: 'admin-entry-route',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === '/admin' || req.url?.startsWith('/admin?')) req.url = req.url.replace('/admin', '/admin.html')
      next()
    })
  },
})

const seoMetadata = (siteOrigin: string): Plugin => ({
  name: 'public-site-seo-metadata',
  transformIndexHtml: {
    order: 'post',
    handler(html, context) {
      if (!siteOrigin || context.path !== '/index.html') return html
      const escapedOrigin = siteOrigin.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
      const imageUrl = `${escapedOrigin}/fogo-paixao-header.jpg`
      const absoluteImageTags = html
        .replace('<meta property="og:image" content="/fogo-paixao-header.jpg" />', `<meta property="og:image" content="${imageUrl}" />`)
        .replace('<meta name="twitter:image" content="/fogo-paixao-header.jpg" />', `<meta name="twitter:image" content="${imageUrl}" />`)
      return absoluteImageTags.replace('</head>', `    <link rel="canonical" href="${escapedOrigin}/" />\n    <meta property="og:url" content="${escapedOrigin}/" />\n  </head>`)
    },
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, appRoot, 'VITE_')
  const devPort = Number(process.env.VITE_DEV_PORT || env.VITE_DEV_PORT || 5173)
  const apiProxyTarget = process.env.VITE_API_PROXY_TARGET || env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:4174'
  let siteOrigin = ''
  try {
    const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || ''
    const configuredUrl = new URL(env.VITE_SITE_URL || (vercelUrl ? `https://${vercelUrl}` : ''))
    if (configuredUrl.protocol === 'https:' || configuredUrl.hostname === 'localhost' || configuredUrl.hostname === '127.0.0.1') siteOrigin = configuredUrl.origin
  } catch {}

  return {
    root: appRoot,
    plugins: [seoMetadata(siteOrigin), adminRoute(), react()],
    resolve: {
      alias: [
        { find: /^react\/jsx-dev-runtime$/, replacement: resolve(backEndNodeModules, 'react/jsx-dev-runtime.js') },
        { find: /^react\/jsx-runtime$/, replacement: resolve(backEndNodeModules, 'react/jsx-runtime.js') },
        { find: /^react-dom\/client$/, replacement: resolve(backEndNodeModules, 'react-dom/client.js') },
        { find: /^react-dom$/, replacement: resolve(backEndNodeModules, 'react-dom/index.js') },
        { find: /^react$/, replacement: resolve(backEndNodeModules, 'react/index.js') },
      ],
    },
    server: {
      port: devPort,
      strictPort: true,
      proxy: {
        '/api': { target: apiProxyTarget, changeOrigin: false },
        '/robots.txt': { target: apiProxyTarget, changeOrigin: false },
        '/sitemap.xml': { target: apiProxyTarget, changeOrigin: false },
      },
    },
    build: {
      sourcemap: mode !== 'production',
      rollupOptions: { input: { client: resolve(appRoot, 'index.html'), admin: resolve(appRoot, 'admin.html') } },
    },
  }
})
