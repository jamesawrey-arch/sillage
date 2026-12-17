// Portable, read-only server for the compiled /sillage/ site.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { resolve, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
const here = dirname(fileURLToPath(import.meta.url))
const folder = resolve(here, '../dist')
const wifi = process.argv.includes('--wifi')
const flag = resolve(here, '../stop-wifi.txt')
const port = 41733
const privateIP = /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/
const candidates = Object.entries(networkInterfaces()).flatMap(([name, rows]) =>
  rows
    .filter(
      (r) =>
        r.family === 'IPv4' &&
        !r.internal &&
        privateIP.test(r.address) &&
        !/virtual|vmware|wsl|vpn|hyper-v|docker|vEthernet|tailscale/i.test(name),
    )
    .map((r) => ({ ...r, name })),
)
const adapter = wifi
  ? candidates.find((r) => /wi-?fi|ethernet|wireless/i.test(r.name)) || candidates[0]
  : null
if (wifi && !adapter) {
  console.error('Connect the computer to a trusted home network and reopen this launcher.')
  process.exit(1)
}
const host = adapter?.address || '127.0.0.1'
const site = 'http://' + host + ':' + port + '/sillage/'
const types = {
  '.txt': 'text/plain;charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
}
const assets = new Map()
for (const path of readdirSync(folder, { recursive: true })) {
  const name = path.replaceAll('\\', '/'),
    type = types[extname(name)]
  if (
    type &&
    /^(assets\/[a-z0-9_.-]+|(?:index\.html|manifest\.webmanifest|catalog\.json|licenses\.txt|sw\.js|mark\.svg|[a-z0-9-]+\.(?:png|webp)))$/i.test(
      name,
    )
  )
    assets.set('/sillage/' + name, { type, bytes: readFileSync(resolve(folder, path)) })
}
if (!assets.has('/sillage/index.html')) throw Error('Build the app first.')
const toInt = (ip) => ip.split('.').reduce((n, v) => (n << 8) + Number(v), 0)
const server = createServer(
  { maxHeaderSize: 16384, requestTimeout: 8000, headersTimeout: 7000 },
  (req, res) => {
    const end = (code) => {
      res.writeHead(code)
      res.end()
    }
    if (req.headers.host !== host + ':' + port) return end(403)
    if (adapter && (toInt(req.socket.remoteAddress) ^ toInt(host)) & toInt(adapter.netmask))
      return end(403)
    if (!['GET', 'HEAD'].includes(req.method)) return end(405)
    const path = req.url.split('?')[0]
    if (path === '/' || path === '/sillage') {
      res.writeHead(302, { Location: '/sillage/' })
      return res.end()
    }
    const file = assets.get(path === '/sillage/' ? path + 'index.html' : path)
    if (!file) return end(404)
    res.writeHead(200, {
      'Content-Type': file.type,
      'Content-Length': file.bytes.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; connect-src 'self' https://mcp.10ml.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'none'",
    })
    res.end(req.method === 'HEAD' ? undefined : file.bytes)
  },
)
const open = () => {
  if (process.platform === 'win32' && !process.argv.includes('--quiet'))
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', site], {
      windowsHide: true,
      stdio: 'ignore',
    }).unref()
}
server.on('error', async (err) => {
  if (err.code === 'EADDRINUSE') {
    try {
      const r = await fetch(site + 'manifest.webmanifest', { signal: AbortSignal.timeout(2000) })
      if ((await r.json()).name === 'Sillage') {
        console.log('Sillage is already running at ' + site)
        open()
        return
      }
    } catch {}
  }
  console.error('Could not start Sillage.', err.message)
  process.exitCode = 1
})
server.listen(port, host, () => {
  console.log('\nS I L L A G E\n\n' + site + '\n')
  if (wifi) {
    console.log(
      'Open this address in Safari on the same home network.\nThe public app files are readable by devices on this subnet.\nOnly use on trusted home Wi-Fi. No passwords or notes are sent to this server.\n',
    )
    writeFileSync(flag, 'running')
    setInterval(() => {
      if (existsSync(flag) && readFileSync(flag, 'utf8').trim() === 'stop') process.exit(0)
    }, 1000).unref()
  }
  console.log('Keep this window open. Close it to stop the server.')
  open()
})
