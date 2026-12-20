import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { load } from 'cheerio'
import { initial, render } from './render.mjs'
import '../netlify/functions/portfolio.mjs'

const index = render(initial)
const $ = load(index)
if (index.includes('/admin') || $('.project').length !== initial.projects.items.length) throw Error('Check portfolio output.')
for (const file of ['dist/script.js', 'server/ui/editor.js', 'server/ui/login.js']) {
  new Script(readFileSync(file, 'utf8'), { filename: file })
}
for (const file of ['login.html','editor.html','theme.css']) readFileSync('server/ui/' + file)
for (const asset of $('[src]').toArray()) {
  const src = $(asset).attr('src')
  if (src.startsWith('assets/')) readFileSync('dist/' + src)
}
console.log('Portfolio and editor checked. Found ' + $('.project').length + ' projects.')
