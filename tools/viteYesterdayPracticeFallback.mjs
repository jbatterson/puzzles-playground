/**
 * Serve each game’s index.html for `/…/yesterday` so practice can be URL-driven
 * without a full navigation reload in Vite dev/preview.
 */

/** `/…/puzzlegames/<game>/yesterday` → serve that game’s index entry. */
const YESTERDAY_PATH = /^(.*\/puzzlegames\/[^/]+)\/yesterday\/?$/

/**
 * @param {import('vite').Connect.Server} middlewares
 */
function attachYesterdayFallback(middlewares) {
  middlewares.use((req, _res, next) => {
    if (!req.url) return next()
    const qIndex = req.url.indexOf('?')
    const pathname = qIndex >= 0 ? req.url.slice(0, qIndex) : req.url
    const search = qIndex >= 0 ? req.url.slice(qIndex) : ''
    const m = pathname.match(YESTERDAY_PATH)
    if (!m) return next()
    // Prefer the dedicated yesterday/index.html when present; otherwise the game root.
    req.url = `${m[1]}/yesterday/${search}`
    next()
  })
}

/** @returns {import('vite').Plugin} */
export function yesterdayPracticeFallbackPlugin() {
  return {
    name: 'yesterday-practice-fallback',
    configureServer(server) {
      attachYesterdayFallback(server.middlewares)
    },
    configurePreviewServer(server) {
      attachYesterdayFallback(server.middlewares)
    },
  }
}
