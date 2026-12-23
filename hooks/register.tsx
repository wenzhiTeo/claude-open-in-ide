import type { EngineInterface, PluginOptions, Register } from 'claude-code'

// How an editor takes "open this file at this line" on its command line.
//   vscode:    <cli> [folder] -g file:line:col   (VS Code and its forks)
//   zed:       <cli> [folder] file:line:col
//   jetbrains: <cli> [--line N] file
type Kind = 'vscode' | 'zed' | 'jetbrains'

type Editor = {
  label: string
  kind: Kind
  // The app's name in /Applications, without ".app" (macOS).
  macApp: string
  // Launchers inside the .app bundle, tried in order (macOS).
  bundleCli?: readonly string[]
  // The launcher's name on PATH (Windows and Linux).
  cli?: string
}

const VSCODE_BIN = 'Contents/Resources/app/bin'

export const EDITORS: Readonly<Record<string, Editor>> = {
  'codebuddy-cn': {
    label: 'CodeBuddy',
    kind: 'vscode',
    macApp: 'CodeBuddy CN',
    bundleCli: [`${VSCODE_BIN}/codebuddy`, `${VSCODE_BIN}/code`],
  },
  codebuddy: {
    label: 'CodeBuddy',
    kind: 'vscode',
    macApp: 'CodeBuddy',
    bundleCli: [`${VSCODE_BIN}/codebuddy`, `${VSCODE_BIN}/code`],
    // No PATH default: `codebuddy` on PATH is usually the CodeBuddy Code
    // terminal agent, not the IDE. Set cliPath on Windows and Linux.
  },
  vscode: {
    label: 'VS Code',
    kind: 'vscode',
    macApp: 'Visual Studio Code',
    bundleCli: [`${VSCODE_BIN}/code`],
    cli: 'code',
  },
  cursor: {
    label: 'Cursor',
    kind: 'vscode',
    macApp: 'Cursor',
    bundleCli: [`${VSCODE_BIN}/cursor`, `${VSCODE_BIN}/code`],
    cli: 'cursor',
  },
  windsurf: {
    label: 'Windsurf',
    kind: 'vscode',
    macApp: 'Windsurf',
    bundleCli: [`${VSCODE_BIN}/windsurf`, `${VSCODE_BIN}/code`],
    cli: 'windsurf',
  },
  trae: {
    label: 'Trae',
    kind: 'vscode',
    macApp: 'Trae',
    bundleCli: [`${VSCODE_BIN}/trae`, `${VSCODE_BIN}/code`],
    cli: 'trae',
  },
  'trae-cn': {
    label: 'Trae',
    kind: 'vscode',
    macApp: 'Trae CN',
    bundleCli: [`${VSCODE_BIN}/trae`, `${VSCODE_BIN}/code`],
  },
  zed: {
    label: 'Zed',
    kind: 'zed',
    macApp: 'Zed',
    bundleCli: ['Contents/MacOS/cli'],
    cli: 'zed',
  },
  goland: { label: 'GoLand', kind: 'jetbrains', macApp: 'GoLand', cli: 'goland' },
  idea: { label: 'IntelliJ IDEA', kind: 'jetbrains', macApp: 'IntelliJ IDEA', cli: 'idea' },
  pycharm: { label: 'PyCharm', kind: 'jetbrains', macApp: 'PyCharm', cli: 'pycharm' },
  webstorm: { label: 'WebStorm', kind: 'jetbrains', macApp: 'WebStorm', cli: 'webstorm' },
}

export type Target = { path: string; line?: number; column?: number }

type Opened = { ok: boolean; message: string }

const editorOf = (options: PluginOptions): Editor =>
  EDITORS[String(options.editor ?? '')] ?? EDITORS['codebuddy-cn']!

const isAbsolute = (path: string) => path.startsWith('/') || /^[A-Za-z]:[\\/]/.test(path)

const baseName = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? path

const decode = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/**
 * Reads a path out of a link, a code span or typed text: `file://` URLs,
 * `#L12` anchors, and `path:12` or `path:12:3` suffixes. Web links and other
 * schemes are not paths.
 */
export function parseTarget(raw: string): Target | undefined {
  let text = raw.trim().replace(/^[`'"<]+|[`'">]+$/g, '')
  if (text === '') return undefined

  let line: number | undefined
  let column: number | undefined

  if (/^file:/i.test(text)) {
    try {
      const url = new URL(text)
      const anchor = /^#L(\d+)(?:C(\d+))?/.exec(url.hash)
      if (anchor) {
        line = Number(anchor[1])
        column = anchor[2] === undefined ? undefined : Number(anchor[2])
      }
      text = decode(url.pathname)
      // file:///C:/x on Windows
      if (/^\/[A-Za-z]:\//.test(text)) text = text.slice(1)
    } catch {
      return undefined
    }
  } else if (/^[A-Za-z][A-Za-z0-9+.-]+:/.test(text)) {
    // http:, https:, mailto: ... (a single letter would be a Windows drive)
    return undefined
  } else {
    const anchor = /#L(\d+)(?:C(\d+))?(?:-L?\d+)?$/.exec(text)
    if (anchor) {
      line = Number(anchor[1])
      column = anchor[2] === undefined ? undefined : Number(anchor[2])
      text = text.slice(0, anchor.index)
    }
    text = decode(text)
  }

  const suffix = /:(\d+)(?::(\d+)|-\d+)?$/.exec(text)
  if (suffix && line === undefined) {
    line = Number(suffix[1])
    column = suffix[2] === undefined ? undefined : Number(suffix[2])
    text = text.slice(0, suffix.index)
  }

  if (text === '') return undefined

  return { path: text, line, column }
}

/** Makes the target's path absolute: `~` from HOME, relative from the session's folder. */
export function resolveTarget(target: Target, cwd: string, home: string | undefined): Target {
  let { path } = target
  if ((path === '~' || path.startsWith('~/')) && home !== undefined) {
    path = home + path.slice(1)
  } else if (!isAbsolute(path)) {
    path = `${cwd.replace(/[\\/]+$/, '')}/${path.replace(/^\.\//, '')}`
  }

  return { ...target, path }
}

/** What a code span or a selection must look like before it is checked on disk. */
const looksLikePath = (text: string) =>
  text.length <= 1024 &&
  !/\s/.test(text.trim()) &&
  (/[\\/]/.test(text) || /\.[A-Za-z0-9]{1,10}(?::\d+(?::\d+)?)?$/.test(text.trim()))

type Probe = (path: string) => Promise<boolean | undefined>

/** The file a context menu was opened on, if any. */
export async function findTarget(
  props: { link?: { href: string }; code?: { text: string; isBlock: boolean }; selection?: { text: string } },
  cwd: string,
  home: string | undefined,
  exists: Probe,
): Promise<Target | undefined> {
  if (props.link !== undefined) {
    const parsed = parseTarget(props.link.href)
    if (parsed !== undefined) {
      const target = resolveTarget(parsed, cwd, home)
      // A link that is not a web address is most likely a file: offer it
      // unless the disk says it is not there.
      if ((await exists(target.path)) !== false) return target
    }
  }

  for (const text of [props.code?.isBlock === false ? props.code.text : undefined, props.selection?.text]) {
    if (text === undefined || !looksLikePath(text)) continue
    const parsed = parseTarget(text)
    if (parsed === undefined) continue
    const target = resolveTarget(parsed, cwd, home)
    if ((await exists(target.path)) === true) return target
  }

  return undefined
}

/** The command line that opens the target, for a launcher of this kind. */
export function argsFor(kind: Kind, target: Target, project: string | undefined, isFolder: boolean): string[] {
  const { path, line, column } = target
  const at = line === undefined ? path : `${path}:${line}${column === undefined ? '' : `:${column}`}`
  const folder = project !== undefined && !isFolder && path.startsWith(`${project}/`) ? [project] : []

  switch (kind) {
    case 'vscode':
      return isFolder ? [path] : line === undefined ? [...folder, path] : [...folder, '-g', at]
    case 'zed':
      return isFolder ? [path] : [...folder, at]
    case 'jetbrains':
      return line === undefined || isFolder ? [path] : ['--line', String(line), path]
  }
}

async function probe($: EngineInterface, path: string): Promise<boolean | undefined> {
  try {
    return await $.fs.exists(path)
  } catch {
    return undefined
  }
}

async function isDirectory($: EngineInterface, path: string): Promise<boolean> {
  try {
    return (await $.fs.stat(path)).kind === 'dir'
  } catch {
    return false
  }
}

async function launch($: EngineInterface, argv: readonly string[]): Promise<string | undefined> {
  try {
    const { exitCode, stderr } = await $.process.run(argv, { timeoutMs: 20_000 })

    return exitCode === 0 ? undefined : stderr.trim().split('\n')[0] || `exit code ${exitCode}`
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

async function openIn(
  $: EngineInterface,
  options: PluginOptions,
  target: Target,
  project: string,
): Promise<Opened> {
  const editor = editorOf(options)
  const isFolder = await isDirectory($, target.path)
  const args = argsFor(editor.kind, target, project, isFolder)
  const name = isFolder && target.path === project ? 'the project' : baseName(target.path)
  const done = (failure: string | undefined): Opened =>
    failure === undefined
      ? { ok: true, message: `Opened ${name} in ${editor.label}` }
      : { ok: false, message: `Could not open ${name} in ${editor.label}: ${failure}` }

  const cliPath = String(options.cliPath ?? '').trim()
  if (cliPath !== '') return done(await launch($, [cliPath, ...args]))

  const { platform } = await $.session.info()

  if (platform !== 'macos') {
    if (editor.cli === undefined) {
      return done(`set the plugin's cliPath option to ${editor.label}'s command-line launcher`)
    }

    return done(await launch($, [editor.cli, ...args]))
  }

  const home = await $.env.get('HOME')
  const roots = ['/Applications', ...(home === undefined ? [] : [`${home}/Applications`])]
  let app: string | undefined
  for (const root of roots) {
    const candidate = `${root}/${editor.macApp}.app`
    if ((await probe($, candidate)) === true) {
      app = candidate
      break
    }
  }

  if (app !== undefined) {
    for (const relative of editor.bundleCli ?? []) {
      const cli = `${app}/${relative}`
      if ((await probe($, cli)) === true) return done(await launch($, [cli, ...args]))
    }
  }

  // No launcher in the bundle: let macOS open it. JetBrains IDEs take their
  // arguments through `open --args`; the others get the path (no line).
  const appRef = app ?? editor.macApp
  if (editor.kind === 'jetbrains') {
    return done(await launch($, ['open', '-na', appRef, '--args', ...args]))
  }

  return done(await launch($, ['open', '-a', appRef, target.path]))
}

export const register: Register = (on, options) => {
  const editor = editorOf(options)

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'open-in-ide',
      description: `Open the project, or a file, in ${editor.label}`,
      argumentHint: '[path[:line]]',
    })

    return next(e)
  })

  on('command.run', { command: 'open-in-ide' }, async ($, e) => {
    // Not session.cwd(): that follows the shell's `cd`.
    const project = await $.session.root()
    const home = await $.env.get('HOME')
    const parsed = e.args.trim() === '' ? { path: project } : parseTarget(e.args)
    if (parsed === undefined) {
      return { text: `Not a file path: ${e.args.trim()}`, isTextDisplayOnly: true }
    }

    const target = resolveTarget(parsed, project, home)
    if ((await probe($, target.path)) === false) {
      return { text: `No such file: ${target.path}`, isTextDisplayOnly: true }
    }

    const { message } = await openIn($, options, target, project)

    return { text: message, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'ContextMenu' }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const project = await $.session.root()
    const home = await $.env.get('HOME')
    const file = await findTarget(e.props, project, home, path => probe($, path))

    const press = (target: Target) => async () => {
      const { ok, message } = await openIn($, options, target, project)
      $.ui.toast(message, ok ? { timeoutMs: 2500 } : undefined)
    }

    return (
      <Box flexDirection="column">
        {file !== undefined && (
          <Button key="open-file" onPress={press(file)}>
            Open in {editor.label}{' '}
            <Text dimColor>
              {baseName(file.path)}
              {file.line === undefined ? '' : `:${file.line}`}
            </Text>
          </Button>
        )}
        <Button key="open-project" onPress={press({ path: project })}>
          Open project in {editor.label} <Text dimColor>{baseName(project)}</Text>
        </Button>
      </Box>
    )
  })
}
