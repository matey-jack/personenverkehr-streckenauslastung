#!/usr/bin/env bash
# Claude Code Stop hook: when Claude finishes a turn and files of the TypeScript code
# have changed (uncommitted, or committed but not yet pushed), run `npm run check` (types,
# formatting, lint rules) and `npm test`.
# On failure it behaves like gradle-check.sh: exit code 2 makes Claude continue and fix the problem,
# and if the checks fail again on that follow-up stop, it only warns the user.
set -u
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
input=$(cat)

# The files in the root folder are the configuration of the workspaces.
paths=(domain pipeline web ':(glob)*.json' ':(glob)*.ts')
changed=$(git status --porcelain -- "${paths[@]}"
    git diff --name-only '@{upstream}...HEAD' -- "${paths[@]}" 2>/dev/null)
[ -z "$changed" ] && exit 0

export NO_COLOR=1
if output=$({ npm run check && npm test; } 2>&1); then
    exit 0
fi
summary=$(printf '%s\n' "$output" | tail -n 60)

if printf '%s' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
    msg="The checks of the TypeScript code still fail after Claude's fix attempt; see the output of npm run check and npm test."
    printf '{"systemMessage": "%s"}\n' "$msg"
    exit 0
fi
printf 'The checks of the TypeScript code failed (types, formatting, lint rules, or tests). Fix it; `npm run format` fixes most findings of Biome, and `npm ci` installs missing dependencies.\n\n%s\n' "$summary" >&2
exit 2
