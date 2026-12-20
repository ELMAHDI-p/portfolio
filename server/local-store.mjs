import { readFileSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { digest, token } from './auth.mjs'

export function localStore(folder) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  function read(key) {
    try { return readFileSync(join(folder, key)) }
    catch (err) { if (err.code !== 'ENOENT') throw err }
  }
  function write(key, value) {
    const temporary = join(folder, token() + '.tmp')
    writeFileSync(temporary, value, {mode: 0o600})
    renameSync(temporary, join(folder, key))
  }
  return {
    get(key) {
      const bytes = read(key)
      return bytes && {data: JSON.parse(bytes.toString()), etag: digest(bytes)}
    },
    put(key, data, etag) {
      // No await between checking the revision and replacing the file.
      const old = read(key)
      if ((old && digest(old)) !== etag) return false
      write(key, JSON.stringify(data))
      return true
    },
    remove: key => rmSync(join(folder, key), {force: true}),
    putImage: write,
    getImage: read
  }
}
