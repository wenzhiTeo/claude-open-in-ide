import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const CWD = '/Users/me/project'
const APP = '/Applications/CodeBuddy CN.app'
const CLI = `${APP}/Contents/Resources/app/bin/code`
const FILES = new Set([CWD, `${CWD}/src/main.go`, APP, CLI])

// How the person typed a command, as the engine stamps it.
const TYPED = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } } as const

const MENU = { plugin: 'open-in-ide', surface: 'desktop', component: 'ContextMenu' } as const

// Nothing sits beneath the plugin in a test: these hooks stand for the engine
// on a Mac where CodeBuddy CN is installed. Each returns what ran.
function fakeMac(on: On, shell = CWD) {
  const ran: (readonly string[])[] = []
  on('session.root', () => ({ value: CWD }))
  on('session.cwd', () => ({ value: shell }))
  on('session.info', () => ({ value: { transcriptPath: '/tmp/t.jsonl', platform: 'macos' } }))
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/Users/me' : undefined }))
  on('fs.exists', (_, e) => ({ value: FILES.has(e.path) }))
  on('fs.stat', (_, e) => ({
    value: { kind: e.path === CWD ? 'dir' : 'file', size: 0, mtimeMs: 0, isLink: false },
  }))
  on('process.run', (_, e) => {
    ran.push(e.argv)

    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('ui.toast', () => ({ value: undefined }))

  return ran
}

test('a file link opens that file at its line, inside the project window', async ($, on) => {
  const ran = fakeMac(on)
  const ui = await $.ui.mount({ ...MENU, props: { link: { href: 'src/main.go:42' } } })

  await ui.press({ key: 'open-file' })
  expect(ran).toEqual([[CLI, CWD, '-g', `${CWD}/src/main.go:42`]])
  await ui.unmount()
})

test('the project row opens the session folder', async ($, on) => {
  const ran = fakeMac(on)
  const ui = await $.ui.mount({ ...MENU, props: {} })

  expect(await ui.find({ key: 'open-file' })).toBeUndefined()
  await ui.press({ key: 'open-project' })
  expect(ran).toEqual([[CLI, CWD]])
  await ui.unmount()
})

test('a shell cd into another folder does not change what opens', async ($, on) => {
  const ran = fakeMac(on, `${CWD}/.claude/worktrees/public`)
  const ui = await $.ui.mount({ ...MENU, props: { link: { href: 'src/main.go:42' } } })

  await ui.press({ key: 'open-project' })
  await ui.press({ key: 'open-file' })
  await ui.unmount()
  await $.command.run({ ...TYPED, command: 'open-in-ide', args: '' })
  expect(ran).toEqual([[CLI, CWD], [CLI, CWD, '-g', `${CWD}/src/main.go:42`], [CLI, CWD]])
})

test('a web link gets no file row', async ($, on) => {
  fakeMac(on)
  const ui = await $.ui.mount({ ...MENU, props: { link: { href: 'https://example.com/a.go' } } })

  expect(await ui.find({ key: 'open-file' })).toBeUndefined()
  expect(await ui.find({ key: 'open-project' })).toBeDefined()
  await ui.unmount()
})

test('inline code naming a file that exists gets a row; one that does not, none', async ($, on) => {
  fakeMac(on)
  const there = await $.ui.mount({ ...MENU, props: { code: { text: 'src/main.go', isBlock: false } } })
  expect(await there.find({ key: 'open-file' })).toBeDefined()
  await there.unmount()

  const missing = await $.ui.mount({ ...MENU, props: { code: { text: 'src/gone.go', isBlock: false } } })
  expect(await missing.find({ key: 'open-file' })).toBeUndefined()
  await missing.unmount()
})

test('/open-in-ide takes a path with a line', async ($, on) => {
  const ran = fakeMac(on)
  const result = await $.command.run({ ...TYPED, command: 'open-in-ide', args: 'src/main.go:7' })

  expect(result.text).toBe('Opened main.go in CodeBuddy')
  expect(ran).toEqual([[CLI, CWD, '-g', `${CWD}/src/main.go:7`]])
})

test('a JetBrains IDE without a launcher goes through open --args', { options: { editor: 'goland' } }, async ($, on) => {
  const ran = fakeMac(on)
  await $.command.run({ ...TYPED, command: 'open-in-ide', args: 'src/main.go:7' })

  expect(ran).toEqual([['open', '-na', 'GoLand', '--args', '--line', '7', `${CWD}/src/main.go`]])
})
