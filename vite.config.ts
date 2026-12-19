import { execFile } from 'node:child_process'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Rebuilds people.json and the photos whenever something in content/ changes. One build at a time:
 * a change made during a build starts one more build once it is done, so the last change always counts.
 */
function contentPlugin(): Plugin {
  return {
    name: 'family-content',
    configureServer(server) {
      const dir = path.resolve('content')
      const { logger } = server.config
      server.watcher.add(dir)

      let running = false
      let again = false
      const rebuild = () => {
        if (running) {
          again = true
          return
        }
        running = true
        execFile(process.execPath, ['scripts/build-content.mjs'], (err, _out, stderr) => {
          if (err) logger.error(stderr || err.message)
          else logger.info('content rebuilt')
          running = false
          if (again) {
            again = false
            rebuild()
          }
        })
      }

      // Saving several files at once (or an editor's temporary files) is a single change.
      let timer: ReturnType<typeof setTimeout> | undefined
      server.watcher.on('all', (_event, file) => {
        if (!file.startsWith(dir + path.sep)) return
        clearTimeout(timer)
        timer = setTimeout(rebuild, 150)
      })
    },
  }
}

/**
 * Asks for this font from the start, alongside the scripts. Otherwise it is only asked for once
 * the page shows text, and the stars wait for it: their names are painted in it. The font keeps
 * the name the build gives it (with its hash), so it can be kept for good.
 */
function preloadFontPlugin(file: string): Plugin {
  let base = '/'
  return {
    name: 'preload-font',
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml(_html, { bundle }) {
      let href = base + file
      if (bundle) {
        const built = Object.values(bundle).find(
          (out) => out.type === 'asset' && out.originalFileNames.some((name) => path.resolve(name) === path.resolve(file)),
        )
        if (!built) throw new Error(`${file} is not in the build: is it still used in the stylesheet?`)
        href = base + built.fileName
      }
      return [
        { tag: 'link', attrs: { rel: 'preload', href, as: 'font', type: 'font/woff2', crossorigin: true }, injectTo: 'head' },
      ]
    },
  }
}

/**
 * Adds Google Analytics to the published page when VITE_GA_ID (a "G-..." measurement ID) is
 * set. Only in builds, so working on the site locally is never counted as a visit.
 */
function analyticsPlugin(): Plugin {
  let id = ''
  return {
    name: 'google-analytics',
    apply: 'build',
    configResolved(config) {
      id = (loadEnv(config.mode, config.envDir || process.cwd(), 'VITE_').VITE_GA_ID ?? '').trim()
      if (id && !/^G-[A-Z0-9]+$/.test(id)) {
        throw new Error(`VITE_GA_ID should look like G-XXXXXXXXXX, but is "${id}"`)
      }
    },
    transformIndexHtml() {
      if (!id) return
      return [
        {
          tag: 'script',
          attrs: { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${id}` },
          injectTo: 'head',
        },
        {
          tag: 'script',
          children:
            'window.dataLayer = window.dataLayer || [];' +
            'function gtag(){dataLayer.push(arguments);}' +
            `gtag('js', new Date());gtag('config', '${id}');`,
          injectTo: 'head',
        },
      ]
    },
  }
}

export default defineConfig({
  // Served from the root of the domain: links to a side of the family (/machado) are real
  // paths, so the page's files must be found from any of them.
  base: '/',
  plugins: [react(), contentPlugin(), preloadFontPlugin('src/fonts/hanken-grotesk-latin.woff2'), analyticsPlugin()],
  test: { include: ['tests/**/*.test.ts'] },
})
