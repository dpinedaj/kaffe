// One build of the current code per test run, shared by every browser test file and never written to dist/.
//
// Playwright has no once-per-run hook we can use here, but all the workers of a run (restarted ones too) are children
// of one runner process. That process names the run's folder. The first worker to create the folder starts this file
// as a detached "keeper" process, which builds, serves the build and, once the runner is gone (finished, stopped with
// Ctrl-C or killed), stops what it started and removes the folder. The other workers wait for what the keeper reports.
const { spawn, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const WAIT_MS = 170_000 // under the 180 s of the hooks that wait, so the reason shows instead of a bare timeout

/** When a process started, or null once it is gone. Tells the runner apart from a later process with its number. */
function startOf(pid) {
  try {
    if (fs.existsSync('/proc/self/stat')) {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8')
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
      return fields[0] === 'Z' ? null : fields[19]
    }
    return execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8' }).replace(/\W/g, '') || null
  } catch {
    return null
  }
}

const read = (file) => {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** This run's folder. The first worker to ask makes it and starts its keeper. */
function runFolder() {
  const runner = process.ppid
  const started = startOf(runner)
  const dir = path.join(os.tmpdir(), `kaffe-e2e-${runner}-${started}`)
  let first = true
  try {
    fs.mkdirSync(dir)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    first = false
  }
  if (first) {
    console.log(`[run-build] building the current code, once for this run, in ${dir}`)
    const keeper = spawn(process.execPath, [__filename, dir, String(runner), started], { cwd: ROOT, detached: true, stdio: 'ignore' })
    keeper.unref()
    fs.writeFileSync(path.join(dir, 'keeper'), String(keeper.pid))
  }
  return dir
}

/** What the keeper of this run reports: { dist, url }. */
async function run() {
  const dir = runFolder()
  const until = Date.now() + WAIT_MS
  const grace = Date.now() + 10_000
  for (;;) {
    const state = read(path.join(dir, 'state.json'))
    if (state) {
      const { error, ...ready } = JSON.parse(state)
      if (error) throw new Error(`The build for this test run failed.\n${error}`)
      return ready
    }
    const keeper = Number(read(path.join(dir, 'keeper')))
    if (keeper ? !startOf(keeper) : Date.now() > grace) throw new Error(`The process building for this test run is gone (${dir}).`)
    if (Date.now() > until) throw new Error(`No build for this test run after ${WAIT_MS / 1000} s (${dir}).`)
    await sleep(200)
  }
}

/** The folder holding this run's build of the current code. */
const buildDir = async () => (await run()).dist

/** The app under test: QA_BASE_URL if given (nothing is built), or this run's build, served. */
const appURL = async () => process.env.QA_BASE_URL || (await run()).url

/** A new scratch folder that goes away with the run, even when the test that made it is stopped half way. */
const tempDir = (prefix) => fs.mkdtempSync(path.join(runFolder(), prefix))

module.exports = { buildDir, appURL, tempDir }

// ---- The keeper ----

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })

function keep(dir, runner, started) {
  const children = new Set()
  const dist = path.join(dir, 'dist')
  // Each child leads its own process group, so that npm's own children stop with it.
  const start = (command, args) => {
    const child = spawn(command, args, { cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    children.add(child)
    child.output = ''
    const collect = (data) => (child.output = (child.output + data).slice(-6000))
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.ended = new Promise((resolve) => {
      child.on('error', (error) => (collect(String(error)), resolve(-1)))
      child.on('close', (code) => (children.delete(child), resolve(code)))
    })
    return child
  }
  const report = (state) => {
    fs.writeFileSync(path.join(dir, 'state.tmp'), JSON.stringify(state))
    fs.renameSync(path.join(dir, 'state.tmp'), path.join(dir, 'state.json'))
  }
  const stop = () => {
    for (const child of children) {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        // already gone
      }
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    process.exit()
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  setInterval(() => startOf(runner) !== started && stop(), 200)

  async function serve() {
    const build = start('npm', ['run', 'build', '--', '--outDir', dist, '--emptyOutDir'])
    const code = await build.ended
    if (code !== 0) return report({ error: `npm run build ended with ${code}:\n${build.output}` })
    if (process.env.QA_BASE_URL) return report({ dist })
    let preview
    // A free port can be taken before the server has it: the server then exits, and another port is tried.
    for (let attempt = 0; attempt < 3; attempt++) {
      const port = await freePort()
      preview = start(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', dist, '--host', '127.0.0.1', '--port', String(port), '--strictPort'])
      let exited = false
      preview.ended.then(() => (exited = true))
      const url = `http://127.0.0.1:${port}`
      // Vite prints its address only once it holds the port, so an answer from someone else's server does not count.
      for (let i = 0; i < 300 && !exited; i++) {
        if (preview.output.includes('Local') && (await fetch(url).then((r) => r.ok, () => false))) return report({ dist, url })
        await sleep(100)
      }
      if (!exited) break
    }
    report({ error: `vite preview did not start:\n${preview.output}` })
  }
  serve().catch((error) => report({ error: String(error.stack || error) }))
}

if (require.main === module) keep(process.argv[2], Number(process.argv[3]), process.argv[4])
