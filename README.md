# claude-open-in-ide

A Claude Code mod that opens your project, or a file at a specific line, in the IDE you actually use: CodeBuddy, VS Code, Cursor, Windsurf, Trae, Zed, or a JetBrains IDE.

Claude Code's built-in "Open in" menu only covers a few editors. This mod adds:

- **Right-click menu rows** in the Claude desktop app:
  - **Open project in \<IDE\>**: opens the session's folder.
  - **Open in \<IDE\>**: shows up when you right-click a file link, or a path written as inline code (for example `src/main.go:42`). It opens that file at that line, in the project's window.
- **A slash command** that works in the terminal and in the desktop app:
  - `/open-in-ide` opens the project.
  - `/open-in-ide <path>[:line[:column]]` opens a file.

## Requirements

- Claude Code CLI 2.1.330 or later, or the Claude desktop app 2.1.286 or later (mods support).
- The IDE installed on the same machine Claude Code runs on.

## Install

### From GitHub

In a Claude Code terminal session:

```
/plugin install open-in-ide --marketplace wenzhiTeo/claude-open-in-ide
```

Answer `y` to add the marketplace, then pick the **user** scope so the mod runs in every session.

From a shell:

```bash
claude plugin install open-in-ide --marketplace wenzhiTeo/claude-open-in-ide
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `wenzhiTeo/claude-open-in-ide`, then **Add plugin**.

### From a local clone

```bash
git clone https://github.com/wenzhiTeo/claude-open-in-ide.git
claude plugin marketplace add ./claude-open-in-ide
claude plugin install open-in-ide@open-in-ide --scope user
```

Claude Code reads a local marketplace straight from the folder, so after you edit the code, run `/reload-plugins` in a session to pick up the change.

New sessions load the mod automatically. In a session that was already open, run `/reload-plugins`.

## Usage

### Right-click (desktop app)

Right-click anywhere in the conversation:

| What you right-click | Rows you get |
| --- | --- |
| Anything | **Open project in \<IDE\>** |
| A link to a local file | **Open in \<IDE\>** (with the line, if the link has one) |
| Inline code that names a file that exists, such as `hooks/register.tsx:120` | **Open in \<IDE\>** |
| Selected text that is a file path | **Open in \<IDE\>** |

Web links (`https://...`) never get a file row.

### Slash command

```
/open-in-ide                      # open the project folder
/open-in-ide src/main.go          # open a file
/open-in-ide src/main.go:42       # open a file at line 42
/open-in-ide src/main.go:42:7     # line 42, column 7
/open-in-ide ~/notes/todo.md      # absolute and ~ paths work too
```

### Path formats it understands

- Relative paths, resolved against the session's project folder: `src/main.go`, `./src/main.go`
- Absolute and home paths: `/Users/me/project/a.go`, `~/project/a.go`, `C:\project\a.go`
- Line and column suffixes: `a.go:42`, `a.go:42:7`, `a.go:42-50` (opens line 42)
- GitHub-style anchors: `a.go#L42`, `a.go#L42C7`
- `file://` URLs, including percent-encoded ones

## Configuration

The mod has two options:

| Option | Default | What it does |
| --- | --- | --- |
| `editor` | `codebuddy-cn` | Which IDE to open. |
| `cliPath` | empty | Full path to the IDE's command-line launcher. Leave it empty on macOS, where the mod finds the launcher itself. |

Supported `editor` values:

| Value | IDE | Jumps to a line |
| --- | --- | --- |
| `codebuddy-cn` | CodeBuddy (China edition, `CodeBuddy CN.app`) | yes |
| `codebuddy` | CodeBuddy (international edition) | yes |
| `vscode` | Visual Studio Code | yes |
| `cursor` | Cursor | yes |
| `windsurf` | Windsurf | yes |
| `trae` | Trae | yes |
| `trae-cn` | Trae (China edition) | yes |
| `zed` | Zed | yes |
| `goland` | GoLand | yes |
| `idea` | IntelliJ IDEA | yes |
| `pycharm` | PyCharm | yes |
| `webstorm` | WebStorm | yes |

To change the options, run this in a Claude Code terminal session:

```
/plugin configure open-in-ide@open-in-ide
```

Or set them from a shell at install time:

```bash
claude plugin install open-in-ide@open-in-ide --scope user --config editor=cursor
```

## How it opens the IDE

**macOS.** The mod looks for the app in `/Applications` and `~/Applications`, then runs the launcher bundled inside it:

- VS Code and its forks (CodeBuddy, Cursor, Windsurf, Trae): `<App>.app/Contents/Resources/app/bin/<cli> <project> -g <file>:<line>:<column>`
- Zed: `Zed.app/Contents/MacOS/cli <project> <file>:<line>:<column>`
- JetBrains IDEs: `open -na <App>.app --args --line <line> <file>`

When the app has no launcher it can find, the mod falls back to `open -a <App> <path>`, which opens the file without jumping to the line.

**Windows and Linux.** The mod runs the launcher from your `PATH` (`code`, `cursor`, `windsurf`, `trae`, `zed`, `goland`, `idea`, `pycharm`, `webstorm`). CodeBuddy has no default there, because `codebuddy` on `PATH` is usually the CodeBuddy Code terminal agent rather than the IDE. Set `cliPath` to the IDE's launcher: for VS Code-based IDEs it is the file in the `bin` folder of the IDE's install directory. `cliPath` also works on macOS if your app lives somewhere unusual.

The mod has been tested on macOS only. Windows and Linux support follows the same launcher conventions but is untested; reports and fixes are welcome.

## What it runs, reads and sends

- **Runs:** your IDE's command-line launcher, or macOS's `open`, and only when you click one of its rows or type `/open-in-ide`. If you set `cliPath`, it runs the program at that path.
- **Reads:** the session's project folder, your operating system, the `HOME` environment variable, and whether the path you clicked or typed exists and is a file or a folder. It never reads what is inside your files.
- **Sends:** nothing. The mod makes no network requests, collects no data and stores nothing. Your IDE is a separate program with its own privacy policy.

The mod is an independent project. It is not made or endorsed by Anthropic or by the makers of the IDEs it opens.

## Limitations

- The right-click rows only appear in the Claude **desktop app**. The terminal has no context menu, so use `/open-in-ide` there.
- Paths are resolved against the session's project folder, even after a shell `cd` elsewhere. In a session with no project folder, "Open project" opens the folder the app created for that session.
- Mods cannot add entries to the desktop app's right-hand sidebar or its built-in "Open in" menu.
- The mod opens the IDE on the machine where Claude Code runs. In a cloud or remote session, that is not your computer.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| No rows from this mod in the right-click menu | Use the desktop app: the terminal has no context menu. In a session that was already open when you installed the mod, run `/reload-plugins`. |
| **Open project** is there, but no **Open in** row for a file | The file has to exist, and relative paths start from the session's project folder. |
| `No such file: ...` | Check the path in the message, or pass an absolute path. |
| The wrong IDE opens | Set the `editor` option. See [Configuration](#configuration). |
| The file opens, but not at the line | On macOS the mod did not find the launcher inside your IDE's app. Set `cliPath` to the launcher. |
| `Could not open ...: set the plugin's cliPath option` | On Windows and Linux this IDE has no default launcher. Set `cliPath`. |
| `Could not open ...` with another message | The launcher failed, and the message is its own. Check that the IDE is installed, or set `cliPath`. |

## Support

Report bugs and ask questions in [GitHub issues](https://github.com/wenzhiTeo/claude-open-in-ide/issues). For a security problem, open an issue that says only that you found one, without the details, and you will get a private way to send them.

## Disable or uninstall

```bash
claude plugin disable open-in-ide@open-in-ide
```

```bash
claude plugin uninstall open-in-ide@open-in-ide
```

`disable` keeps the mod installed; turn it back on with `claude plugin enable open-in-ide@open-in-ide`. Uninstalling removes it from Claude Code and leaves your IDE and your settings alone.

## Development

```
.claude-plugin/plugin.json        manifest and the two options
.claude-plugin/icon.png           icon for the plugin directory
.claude-plugin/marketplace.json   makes this repository installable
hooks/hooks.json                  points at the hooks module
hooks/register.tsx                the mod: context menu, slash command, launchers
tests/open-in-ide.test.tsx        tests, run with no IDE and no session
```

Check, test, and reload:

```bash
claude plugin validate .
claude plugin test .
```

Then run `/reload-plugins` in a Claude Code session.

To add an editor, add an entry to `EDITORS` in `hooks/register.tsx` and its value to the `editor` option's list in `.claude-plugin/plugin.json`.

Mods are an early-access Claude Code API and may change between releases. See the [mods documentation](https://code.claude.com/docs/en/plugins/mods/overview).
