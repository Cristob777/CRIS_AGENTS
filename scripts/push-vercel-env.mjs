#!/usr/bin/env node
/**
 * Reads a .env-style file and pushes each variable to Vercel (production by default).
 * Preview needs a connected Git repo + branch (`vercel env add KEY preview <branch> …`); add manually if needed.
 * Values are passed with --value. Uses piped stdio so the CLI exits on Windows (inherit can hang).
 * On shared machines, avoid running while others can inspect process argv.
 *
 * Usage:
 *   npm run vercel:env
 *   npm run vercel:env -- path/to/.env.local
 *
 * Skips: empty lines, comments, keys with empty values.
 * Requires: logged-in Vercel CLI (`npx vercel login`) and linked project (`npx vercel link`).
 */

import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const root = resolve(__dirname, '..')
const vercelCli = join(root, 'node_modules', 'vercel', 'dist', 'vc.js')

const envPath = resolve(root, process.argv[2] ?? '.env.local')
/** Without Git on the Vercel project, `preview` requires a branch and fails non-interactively. */
const TARGETS = ['production']

const isSensitive = (name) =>
  !name.startsWith('NEXT_PUBLIC_') &&
  /(TOKEN|SECRET|KEY|PASSWORD|PAT|API_KEY|AUTH)/i.test(name)

function parseEnv(content) {
  /** @type {Record<string, string>} */
  const out = {}
  for (const line of content.split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const eq = t.indexOf('=')
    if (eq === -1) continue
    const key = t.slice(0, eq).trim()
    let val = t.slice(eq + 1).trim()
    if (!key) continue
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
      val = val.replace(/\\n/g, '\n').replace(/\\"/g, '"')
    }
    if (val === '') continue
    out[key] = val
  }
  return out
}

function vercelEnvAdd(key, value, environment) {
  return new Promise((resolvePromise, reject) => {
    if (!existsSync(vercelCli)) {
      reject(new Error('Run npm install (missing node_modules/vercel).'))
      return
    }

    const args = [
      vercelCli,
      '--non-interactive',
      'env',
      'add',
      key,
      environment,
      '--value',
      value,
      '--yes',
      '--force',
    ]
    if (isSensitive(key)) args.push('--sensitive')

    const child = spawn(process.execPath, args, {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    })
    child.stdout.pipe(process.stdout)
    child.stderr.pipe(process.stderr)

    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolvePromise()
      else reject(new Error(`vercel env add ${key} (${environment}) exited ${code}`))
    })
  })
}

async function main() {
  if (!existsSync(envPath)) {
    console.error(`File not found: ${envPath}`)
    process.exit(1)
  }

  const raw = readFileSync(envPath, 'utf8')
  const vars = parseEnv(raw)
  const keys = Object.keys(vars)

  if (keys.length === 0) {
    console.error('No variables to push (empty or only comments).')
    process.exit(1)
  }

  console.log(`Pushing ${keys.length} variable(s) from ${envPath} → Vercel (${TARGETS.join(', ')})…`)

  for (const key of keys) {
    const value = vars[key]
    for (const env of TARGETS) {
      process.stdout.write(`  ${key} → ${env} … `)
      try {
        await vercelEnvAdd(key, value, env)
        console.log('ok')
      } catch (e) {
        console.log('failed')
        console.error(e instanceof Error ? e.message : e)
        process.exit(1)
      }
    }
  }

  console.log('\nDone. Trigger a redeploy in Vercel if the last build ran without these variables.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
