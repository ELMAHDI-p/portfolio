import { writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { verifier } from './auth.mjs'

// Do not take passwords on the command line or echo them to the terminal.
let password
if (process.stdin.isTTY) {
  const output = new Writable({ write(chunk, encoding, done) { done() } })
  const prompt = createInterface({ input: process.stdin, output, terminal: true })
  prompt.on('SIGINT', () => process.exit(1))
  process.stdout.write('New admin password (hidden, 12 to 256 characters) ')
  password = await prompt.question('')
  process.stdout.write('\nConfirm password ')
  const confirm = await prompt.question('')
  prompt.close()
  console.log()
  if (password !== confirm) throw new Error('Passwords do not match.')
} else {
  password = ''
  for await (const chunk of process.stdin) password += chunk
  password = password.replace(/\r?\n$/, '')
}
if (password.length < 12 || password.length > 256) throw new Error('Use 12 to 256 characters.')
await writeFile('.env.admin', 'PORTFOLIO_PASSWORD_HASH=' + await verifier(password) + '\n', { mode: 0o600 })
console.log('Saved the password verifier in .env.admin. Restart the local server for it to take effect.')
