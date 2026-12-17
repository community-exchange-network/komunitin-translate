import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
if (
  !['komunitin/index.html', 'ces/index.html', 'preview-source.zip'].every((file) =>
    existsSync('public/' + file),
  )
) {
  execFileSync('npm', ['run', 'preview'], { stdio: 'inherit' })
}
