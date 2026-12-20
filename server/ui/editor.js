'use strict'
const $ = selector => document.querySelector(selector)
const page = $('#page')
const nav = $('#sections')
let schema, categories, local, revision, saved, content, selected = 'profile', project = null
let dirty = false, pending = false, serial = 0, timeout
const hints = {
  profile: 'Set the name, photo and introduction visitors see first.',
  projects: 'Choose a project to edit its story, cover and gallery.',
  experience: 'Arrange positions in the order you want them to appear.',
  about: 'Introduce yourself and list your studies.',
  skills: 'Group your tools, technical skills and language levels.',
  certificates: 'Add the issuing organization and a verification link where available.',
  contact: 'One email address updates Gmail, Outlook, mail apps and the copy button.',
  labels: 'Edit the browser title, section headings, menus and search filters.',
  demos: 'Edit the labels and instructions for the teaching bench and PowerWorld simulations.'
}
const paths = {
  profile:'M4 21a8 8 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  projects:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  experience:'M2 7h20v14H2zM8 7V3h8v4M2 12q10 5 20 0m-10 0v3',
  about:'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v8',
  skills:'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
  certificates:'M18 9a6 6 0 1 1-12 0 6 6 0 1 1 12 0M8 14l-1 8 5-3 5 3-1-8',
  contact:'M2 5h20v14H2zM2 6l10 8L22 6',
  labels:'M3 5h18M3 12h18M3 19h18M6 3v4m11 3v4M9 17v4',
  demos:'M1 12h5l3-8 6 16 3-8h5',
  up:'M12 20V4M5 11l7-7 7 7', down:'M12 4v16M5 13l7 7 7-7',
  remove:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-6 4v7m-4-7v7m8-7v7',
  next:'M9 5l7 7-7 7', back:'M20 12H4m7-7-7 7 7 7',
  plus:'M4 12h16M12 4v16', upload:'M4 15v6h16v-6M12 16V3M6 9l6-6 6 6'
}
function el(tag, cls, text) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text !== undefined) node.textContent = text
  return node
}
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.classList.add('icon')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path = document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}
function button(label, action, cls, symbol, iconOnly = false) {
  const node = el('button', cls)
  node.type = 'button'
  if (symbol) node.append(icon(symbol))
  if (iconOnly) {
    node.setAttribute('aria-label', label)
    node.title = label
  } else node.append(label)
  node.addEventListener('click', action)
  return node
}
function notify(message, error = false) {
  clearTimeout(timeout)
  const toast = $('#notice')
  toast.textContent = message
  toast.classList.toggle('error', error)
  toast.hidden = false
  timeout = setTimeout(() => { toast.hidden = true }, error ? 8500 : 3100)
}
async function request(action, data) {
  const options = {headers:{'X-Portfolio':'editor'}}
  if (data !== undefined) {
    options.method = 'POST'
    options.headers['Content-Type'] = data instanceof Blob ? data.type : 'application/json'
    options.body = data instanceof Blob ? data : JSON.stringify(data)
  }
  const response = await fetch('/admin/' + action, options)
  if (response.status === 401) {
    $('#renew').showModal()
    $('#password').focus()
    throw new Error('Sign in again to continue.')
  }
  const payload = await response.json()
  if (!response.ok) {
    if (payload.path) showField(payload.path)
    throw new Error(payload.error || 'Request failed. Please try again.')
  }
  return payload
}
function menu(open) {
  document.body.classList.toggle('open', open)
  $('#menu').setAttribute('aria-expanded', open)
  $('#shade').hidden = !open
  if (open) nav.querySelector('[aria-current]')?.focus()
}
function state() {
  dirty = JSON.stringify(content) !== JSON.stringify(saved)
  $('#save').disabled = !dirty || pending
  $('#discard').hidden = !dirty
  $('#discard').disabled = pending
  $('#preview').disabled = pending
  $('#logout').disabled = pending
  $('#backups').disabled = pending
  $('#status').textContent = pending ? 'Working…' : dirty ? 'Unsaved changes' : local ? 'Saved on this PC' : 'All changes saved'
  $('#status').classList.toggle('dirty', dirty)
  for (const item of nav.children) {
    const key = item.dataset.group
    item.classList.toggle('changed', JSON.stringify(content[key]) !== JSON.stringify(saved[key]))
  }
}
function choose(section, item = null) {
  selected = section
  project = item
  menu(false)
  draw()
  window.scrollTo(0,0)
  page.querySelector('h1').focus({preventScroll:true})
}
function showField(path) {
  const [section, , index] = path.split('.')
  if (!schema[section]) return
  choose(section, section === 'projects' && index !== undefined ? Number(index) : null)
  const group = document.querySelector('[data-path="' + CSS.escape(path) + '"]')
  group?.scrollIntoView({block:'center'})
  group?.querySelector('input,textarea,select')?.focus({preventScroll:true})
}
function blank(fields) {
  const result = {}
  for (const [key, field] of Object.entries(fields)) {
    if (field.type === 'id') result[key] = 'work-' + crypto.randomUUID().replaceAll('-', '').slice(0, 12)
    else if (field.type === 'categories') result[key] = categories[0]
    else if (field.type === 'list') result[key] = Array.from({length:field.min}, () => blank(field.fields))
    else result[key] = ''
  }
  return result
}
function imageURL(src) {
  if (/^assets\/[\w.-]+$/.test(src)) return '/' + src
  if (/^(https:\/\/|\/media\/)/i.test(src)) return src
  return ''
}
function thumbnail(src) {
  const img = el('img', 'thumb')
  img.alt = ''
  img.loading = 'lazy'
  img.referrerPolicy = 'no-referrer'
  const url = imageURL(src)
  if (url) img.src = url
  else img.hidden = true
  return img
}
function imageInput(container, input, key) {
  const row = el('div','image-line')
  const picture = thumbnail(input.value)
  const preview = el('div', 'picture')
  preview.append(icon('upload'), picture)
  const controls = el('div', 'upload-controls')
  const picker = el('input')
  picker.type = 'file'
  picker.hidden = true
  picker.accept = 'image/png,image/jpeg,image/webp'
  const upload = button('Upload image', () => picker.click(), 'quiet', 'upload')
  controls.append(upload, picker, el('small', '', 'JPG, PNG or WebP up to 3 MB. Uploads get a public URL.'))
  row.append(preview, controls)
  container.append(row)
  if (key === 'cover') input.placeholder = 'Use first gallery image'
  else input.placeholder = 'Upload an image or paste an https:// URL'
  input.addEventListener('change', () => {
    const url = imageURL(input.value.trim())
    picture.hidden = !url
    if (url) picture.src = url
  })
  picker.addEventListener('change', async () => {
    const file = picker.files[0]
    if (!file || pending) return
    if (file.size > 3000000) return notify('Choose an image smaller than 3 MB.', true)
    upload.disabled = pending = true
    page.inert = true
    state()
    try {
      const {src} = await request('upload', file)
      input.value = src
      input.dispatchEvent(new Event('input'))
      input.dispatchEvent(new Event('change'))
      notify('Uploaded. Save to update your portfolio.')
    } catch (err) { notify(err.message, true) }
    finally {
      picker.value = ''
      upload.disabled = pending = page.inert = false
      state()
    }
  })
}
function fieldInput(field, key, record, path) {
  const wrapper = el('div', 'field')
  wrapper.dataset.path = path
  const label = el('label', '', field.label)
  if (field.optional) label.append(el('small', '', 'Optional'))
  wrapper.append(label)
  if (field.type === 'categories') {
    const row = el('div','choices')
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', field.label)
    for (const value of categories) {
      const item = button(content.labels[value] || value, () => {
        const values = new Set(record[key].split(' ').filter(Boolean))
        if (values.has(value)) values.delete(value)
        else values.add(value)
        item.setAttribute('aria-pressed', values.has(value))
        record[key] = [...values].join(' ')
        state()
      }, 'choice')
      item.setAttribute('aria-pressed', record[key].split(' ').includes(value))
      row.append(item)
    }
    wrapper.append(row)
    return wrapper
  }
  const input = el(field.type === 'related' ? 'select' : field.type === 'textarea' ? 'textarea' : 'input')
  if (field.type === 'related') {
    input.add(new Option('No link', ''))
    for (const item of content.projects.items) input.add(new Option(item.title || 'Untitled project', item.id))
  } else {
    if (field.type === 'email' || field.type === 'url') input.type = field.type
    if (field.type === 'textarea') input.rows = Math.max(3, Math.min(10, Math.ceil(record[key].length / 68) + 1))
    input.maxLength = field.max
  }
  input.required = !field.optional
  input.id = 'field-' + (++serial)
  label.htmlFor = input.id
  input.value = record[key]
  input.addEventListener('input', () => {
    record[key] = input.value
    if (path.match(/^projects\.items\.\d+\.title$/)) $('h1').textContent = input.value || 'New project'
    state()
  })
  if (field.type === 'image') imageInput(wrapper, input, key)
  wrapper.append(input)
  if (path.includes('.paragraphs.') && key === 'body') wrapper.append(el('small', '', 'Use **bold** to highlight a result.'))
  if (field.type === 'textarea' || field.type === 'image' || field.type === 'categories' || field.type === 'url') wrapper.classList.add('full')
  return wrapper
}
function move(items, i, delta) {
  const [entry] = items.splice(i, 1)
  items.splice(i + delta, 0, entry)
  draw()
}
function actions(items, i, spec) {
  const controls = el('div','item-actions')
  const up = button('Move ' + spec.item + ' up', () => move(items,i,-1), '', 'up', true)
  const down = button('Move ' + spec.item + ' down', () => move(items,i,1), '', 'down', true)
  const remove = button('Remove ' + spec.item, () => {
    const item = items[i]
    if (!confirm('Remove this ' + spec.item + '? You can discard changes before saving.')) return
    if (item.id) {
      for (const job of content.experience.jobs) if (job.related === item.id) job.related = ''
    }
    items.splice(i,1)
    draw()
  },'danger','remove',true)
  up.disabled = i === 0
  down.disabled = i === items.length - 1
  remove.disabled = items.length <= spec.min
  controls.append(up, down, remove)
  return controls
}
function collection(spec, items, path) {
  const area = el('section','collection full')
  area.dataset.path = path
  const heading = el('div', 'split')
  heading.append(el('h2','',spec.label))
  area.append(heading)
  for (const [i,item] of items.entries()) {
    const block = el('div', 'item')
    const head = el('div', 'split')
    head.append(el('h3','',spec.item[0].toUpperCase()+spec.item.slice(1)+' '+(i+1)), actions(items, i, spec))
    block.append(head, fields(spec.fields, item, path + '.' + i))
    area.append(block)
  }
  if (items.length < spec.max) area.append(button('Add ' + spec.item, () => {
    items.push(blank(spec.fields))
    draw()
    const node = document.querySelector('[data-path="' + path + '"] .item:last-of-type')
    node?.scrollIntoView({block:'center'})
    node?.querySelector('input:not([type=file]),textarea')?.focus({preventScroll:true})
  }, 'quiet add', 'plus'))
  return area
}
function fields(spec, record, path) {
  const grid = el('div', 'fields')
  for (const [key, field] of Object.entries(spec)) {
    if (field.type === 'id') continue
    const fieldPath = path + '.' + key
    if (field.type === 'list') grid.append(collection(field, record[key], fieldPath))
    else grid.append(fieldInput(field, key, record, fieldPath))
  }
  return grid
}
function projectIndex() {
  const items = content.projects.items
  const spec = schema.projects.fields.items
  const tools = el('div', 'project-tools')
  const search = el('input')
  search.type = 'search'
  search.placeholder = 'Find a project or tool'
  search.setAttribute('aria-label', search.placeholder)
  tools.append(search)
  if (items.length < spec.max) tools.append(button('Add project', () => {
    items.unshift(blank(spec.fields))
    choose('projects',0)
    page.querySelector('.field input').focus()
  }, 'solid', 'plus'))
  const rows = el('div','rows')
  items.forEach((item,i) => {
    const row = el('div','project-row')
    const open = button('', () => choose('projects',i), 'open-project')
    const title = el('span')
    title.append(el('strong','', item.title || 'New project'), el('small','', [item.organization,item.detail].filter(Boolean).join(' · ')))
    open.append(thumbnail(item.cover || item.gallery[0].src), title, icon('next'))
    row.append(open, actions(items, i, spec))
    rows.append(row)
  })
  const empty = el('p','hint','No matching projects.')
  empty.hidden = true
  search.addEventListener('input', () => {
    const q = search.value.toLowerCase().trim()
    let count = 0
    Array.from(rows.children).forEach((row,i) => {
      row.hidden = !JSON.stringify(items[i]).toLowerCase().includes(q)
      row.querySelector('.item-actions').hidden = Boolean(q)
      if (!row.hidden) count++
    })
    empty.hidden = count !== 0
  })
  page.append(tools, rows, empty)
}

function draw() {
  page.replaceChildren()
  serial = 0
  for (const link of nav.children) {
    if (link.dataset.group === selected) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  const current = schema[selected]
  const title = el('h1', '', current.label)
  title.tabIndex = -1
  if (project !== null && content.projects.items[project]) {
    const item = content.projects.items[project]
    title.textContent = item.title || 'New project'
    page.append(button('All projects', () => choose('projects'), 'back', 'back'), title,
      fields(current.fields.items.fields, item, 'projects.items.' + project))
  } else {
    project = null
    page.append(title, el('p','hint',hints[selected]))
    if (selected === 'projects') projectIndex()
    else page.append(fields(current.fields, content[selected], selected))
  }
  state()
}
function validateInputs() {
  function check(fields, data, path) {
    for (const [key, field] of Object.entries(fields)) {
      const name = path + '.' + key
      if (field.type === 'list') {
        data[key].forEach((entry,i) => check(field.fields, entry, name + '.' + i))
      } else {
        const value = data[key].trim()
        let message
        if (!field.optional && !value) message = field.label + ' is required.'
        else if (field.type === 'email' && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value)) message = 'Enter a valid email address.'
        else if (value && ['url','image'].includes(field.type)) {
          const isAsset = field.type === 'image' && /^(assets\/[\w.-]+\.(jpg|jpeg|webp|svg|png)|\/media\/[a-f0-9]{64}\.(jpg|webp|png))$/i.test(value)
          if (!isAsset) {
            let url
            try { url = new URL(value) } catch {}
            if (!url || url.protocol !== 'https:' || url.username || url.password || /[\s\\]/.test(value)) message = 'Use a valid https:// link.'
          }
        }
        if (message) {
          showField(name)
          throw new Error(message)
        }
      }
    }
  }
  try {
    for (const [group, spec] of Object.entries(schema)) check(spec.fields, content[group], group)
    return true
  } catch (err) {
    notify(err.message, true)
    return false
  }
}
async function save() {
  if (pending || !dirty || !validateInputs()) return
  pending = page.inert = true
  state()
  try {
    const result = await request('save', {revision, content})
    revision = result.revision
    saved = result.content
    content = structuredClone(saved)
    draw()
    notify(local ? 'Saved on this PC. Refresh the local portfolio to see your edits.' : 'Portfolio updated.')
  } catch (err) { notify(err.message, true) }
  finally {
    pending = page.inert = false
    state()
  }
}
$('#save').addEventListener('click', save)
$('#discard').addEventListener('click', () => {
  if (dirty && confirm('Discard all changes since your last save?')) {
    content = structuredClone(saved)
    choose(selected)
  }
})
$('#logout').addEventListener('click', async () => {
  if (dirty && !confirm('Sign out and discard your unsaved changes?')) return
  try {
    await request('logout', {})
    dirty = false
    location.replace('/admin')
  } catch (err) { notify(err.message, true) }
})
$('#menu').addEventListener('click', () => menu(true))
$('#shade').addEventListener('click', () => menu(false))
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') menu(false)
  if ((event.ctrlKey || event.metaKey) && event.key === 's') {
    event.preventDefault()
    if (!document.querySelector('dialog[open]')) save()
  }
})
window.addEventListener('beforeunload', event => {
  if (dirty) {
    event.preventDefault()
    event.returnValue = true
  }
})
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
const viewer = $('#viewer')
$('#preview').addEventListener('click', async () => {
  if (!validateInputs()) return
  try {
    await request('content')
    const anchor = project === null ? schema[selected].anchor : content.projects.items[project].id
    const form = $('#draft')
    form.action = '/admin/preview#' + anchor
    form.elements.content.value = JSON.stringify(content)
    $('.preview-label').textContent = dirty ? 'Unsaved preview' : 'Preview'
    viewer.showModal()
    form.submit()
    form.elements.content.value = ''
  } catch (err) { notify(err.message, true) }
})
$('#return').addEventListener('click', () => viewer.close())
viewer.addEventListener('close', () => { $('iframe').src = 'about:blank' })
for (const mode of ['wide','small']) $('#' + mode).addEventListener('click', () => {
  viewer.classList.toggle('narrow',mode === 'small')
  $('#wide').setAttribute('aria-pressed',mode === 'wide')
  $('#small').setAttribute('aria-pressed',mode === 'small')
})
$('#renew').addEventListener('cancel', event => event.preventDefault())
document.addEventListener('signedin', () => {
  if (!content) initialize()
  else notify('Signed in. You can continue editing.')
})
async function initialize() {
  try {
    const data = await request('content')
    schema = data.schema
    categories = data.categories
    local = data.local
    revision = data.revision
    saved = data.content
    content = structuredClone(saved)
    for (const [key, section] of Object.entries(schema)) {
      const item = button(section.label, () => choose(key), '', key)
      item.dataset.group = key
      nav.append(item)
    }
    draw()
  } catch (err) {
    page.replaceChildren(el('h1','','Could not load portfolio'),el('p','hint',err.message),button('Retry',initialize,'quiet'))
  }
}

// A backup contains only the validated portfolio model and its referenced uploads.
const backup = $('#backup')
const message = $('#backup-message')
$('#backups').addEventListener('click', () => {
  menu(false)
  message.textContent = ''
  backup.showModal()
})
$('#done').addEventListener('click', () => backup.close())
backup.addEventListener('cancel', event => { if (pending) event.preventDefault() })
function uploads(data) {
  const paths = [data.profile.photo]
  for (const project of data.projects.items) {
    paths.push(project.cover, ...project.gallery.map(photo => photo.src))
  }
  return new Set(paths.filter(path => /^\/media\/[a-f0-9]{64}\.(jpg|png|webp)$/.test(path)))
}
function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}
async function backupOperation(run) {
  if (pending) return
  $('#download').disabled = $('#restore').disabled = $('#done').disabled = pending = true
  state()
  try { await run() }
  catch (err) { message.textContent = err.message || 'Could not read this file.' }
  finally {
    $('#download').disabled = $('#restore').disabled = $('#done').disabled = pending = false
    state()
  }
}
$('#download').addEventListener('click', () => backupOperation(async () => {
  message.textContent = 'Preparing backup…'
  const images = {}
  for (const path of uploads(saved)) {
    const reply = await fetch(path)
    if (!reply.ok) throw new Error('A saved image is missing. Check your uploads.')
    images[path] = await base64(await reply.blob())
  }
  const file = new Blob([JSON.stringify({format:1,content:saved,images})], {type:'application/json'})
  const link = el('a')
  link.href = URL.createObjectURL(file)
  link.download = 'portfolio-' + new Date().toISOString().slice(0,10) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
  message.textContent = 'Your backup is ready.'
}))
$('#restore').addEventListener('click', () => $('#backup-file').click())
$('#backup-file').addEventListener('change', event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file || !confirm('Replace your current draft with this backup? Images in the file will be uploaded now.')) return
  backupOperation(async () => {
    message.textContent = 'Checking backup…'
    const fileData = JSON.parse(await file.text())
    if (fileData?.format !== 1 || !fileData.images) throw new Error('Select a portfolio backup file.')
    const draft = (await request('validate', {content:fileData.content})).content
    const images = new Map()
    for (const path of uploads(draft)) {
      const encoded = fileData.images[path]
      if (typeof encoded !== 'string' || encoded.length > 4000000) throw new Error('Missing or invalid image.')
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
      const hash = await crypto.subtle.digest('SHA-256', bytes)
      const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
      if (digest !== path.slice(7,71)) throw new Error('An image is damaged. Choose another backup.')
      const type = path.endsWith('.jpg') ? 'image/jpeg' : path.endsWith('.png') ? 'image/png' : 'image/webp'
      images.set(path, new Blob([bytes], {type}))
    }
    for (const [path, image] of images) {
      message.textContent = 'Restoring images…'
      const result = await request('upload', image)
      if (result.src !== path) throw new Error('Could not restore an image.')
    }
    content = draft
    backup.close()
    choose('profile')
    notify(dirty ? 'Backup loaded. Review your draft before saving.' : 'This backup matches the saved version.')
  })
})
initialize()
