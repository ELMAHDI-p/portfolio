// The same definitions drive the editor and the server's validation.
const f = (label, type = 'text', max = 180, optional = false) => ({ label, type, max, optional })
const list = (label, item, fields, max = 30, min = 0) => ({ label, item, fields, type: 'list', min, max })
const paragraph = label => f(label, 'textarea', 4000)
const image = (label, optional) => f(label, 'image', 1600, optional)
const link = (label, optional = true) => f(label, 'url', 1600, optional)
const short = label => f(label, 'text', 70)
const optionalText = label => f(label, 'text', 180, true)
const group = (label, anchor, fields) => ({label, anchor, fields})

export const schema = {
  profile: group('Introduction', 'top', {
    first: short('First name'), last: short('Last name'), status: f('Availability'),
    lead: paragraph('Introduction'), location: short('Location'),
    photo: image('Portrait'), alt: f('Portrait description'),
    action: short('Projects button')
  }),
  projects: group('Projects', 'work', {
    items: list('Projects', 'project', {
      id: f('Project ID', 'id', 60),
      title: f('Project title'), organization: f('Organization'), detail: optionalText('Date or topic'),
      categories: f('Categories', 'categories'), excerpt: paragraph('Card summary'),
      cover: image('Custom cover', true), coverAlt: optionalText('Custom cover description'),
      gallery: list('Gallery', 'image', {
        src: image('Image'), caption: f('Caption', 'text', 400), alt: f('Image description', 'text', 500)
      }, 20, 1),
      paragraphs: list('Project story', 'paragraph', {
        heading: short('Heading'), body: paragraph('Text')
      }, 20, 1),
      tags: f('Tools and tags, separated by commas', 'text', 500, true),
      url: link('Project link'), linkText: optionalText('Link label')
    }, 100, 1)
  }),
  experience: group('Experience', 'experience', {
    jobs: list('Experience', 'position', {
      company: f('Company'), time: short('Dates'), role: f('Job title and location'),
      description: paragraph('Description'), related: f('Related project', 'related', 60, true)
    })
  }),
  about: group('About & education', 'about', {
    bio: list('Biography', 'paragraph', { body: paragraph('Text') }, 15),
    schools: list('Education', 'school', { name: f('School'), degree: paragraph('Degree and dates') })
  }),
  skills: group('Skills & languages', 'about', {
    skills: list('Technical toolkit', 'skill group', { title: f('Group name'), detail: paragraph('Skills or language levels') })
  }),
  certificates: group('Certifications', 'credentials', {
    awards: list('Certifications', 'certificate', {
      title: f('Certificate name'), issuer: f('Issued by'), time: short('Date'),
      url: link('Verification link'), label: optionalText('Link label')
    })
  }),
  contact: group('Contact & footer', 'contact', {
    email: f('Email address', 'email', 254), linkedin: link('LinkedIn profile', false),
    heading: f('Contact heading'), text: paragraph('Contact message'),
    emailButton: short('Email button'), linkedinButton: short('LinkedIn buttons'),
    mailTitle: short('Email window title'), mailNote: f('Email instructions'),
    gmail: short('Gmail button'), outlook: short('Outlook button'), app: short('Mail app button'),
    copyright: f('Copyright'), back: short('Back to top button')
  }),
  labels: group('Navigation & page', 'top', {
    title: f('Browser title'), description: paragraph('Search description'),
    navWork: short('Projects menu'), navJobs: short('Experience menu'), navAbout: short('About menu'),
    navAwards: short('Certifications menu'), contact: short('Contact menu'),
    work: short('Projects heading'), jobs: short('Experience heading'), about: short('About heading'),
    education: short('Education heading'), toolkit: short('Skills heading'), awards: short('Certificates heading'),
    search: short('Project search hint'), noResults: f('No matches message'), clear: short('Clear search button'),
    all: short('All filter'), embedded: short('Embedded filter'), energy: short('Energy filter'),
    automation: short('Automation filter'), diagnostics: short('Diagnostics filter'), lab: short('Hardware filter')
  }),
  demos: group('Lab demos', 'bench', {
    simulator: short('AC simulator heading'), scope: short('Chart title'), single: short('Single-phase button'),
    three: short('Three-phase button'), frequency: short('Frequency label'),
    build: f('Build heading'), buildText: paragraph('How the bench was built'), labs: f('Lab heading'),
    labA: f('First experiment'), labAText: paragraph('First experiment description'),
    labB: f('Second experiment'), labBText: paragraph('Second experiment description'),
    labC: f('Third experiment'), labCText: paragraph('Third experiment description'),
    sweep: short('PowerWorld slider label')
  })
}

export const categories = ['embedded', 'energy', 'automation', 'diagnostics', 'lab']
export const mediaPath = /^\/media\/[a-f0-9]{64}\.(jpg|png|webp)$/
export class Problem extends Error {
  constructor(status, message, path) {
    super(message)
    this.status = status
    this.path = path
  }
}

function validWebLink(value) {
  try {
    const url = new URL(value)
    return /^https:\/\//i.test(value) && !url.username && !url.password && !/[\s\\]/.test(value)
  } catch { return false }
}

function validateObject(fields, data, groupName, path) {
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).some(k => !Object.hasOwn(fields, k))) throw new Problem(400, 'Unexpected fields in ' + groupName, path)
  const cleaned = {}
  for (const [key, field] of Object.entries(fields)) {
    const where = path + '.' + key
    const fail = message => { throw new Problem(400, groupName + ' · ' + field.label + ' ' + message, where) }
    const value = data[key]
    if (field.type === 'list') {
      if (!Array.isArray(value) || value.length < field.min || value.length > field.max) fail('needs ' + field.min + ' to ' + field.max + ' entries.')
      cleaned[key] = value.map((entry, i) => validateObject(field.fields, entry,
        field.label + ' ' + (i + 1), where + '.' + i))
      continue
    }
    if (typeof value !== 'string' || value.length > field.max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) fail('is invalid or too long.')
    const text = value.trim()
    cleaned[key] = text
    if (!text && field.optional) continue
    if (!text) fail('is required.')
    if (field.type === 'categories' && text.split(' ').some(x => !categories.includes(x))) fail('must include a listed category.')
    if (field.type === 'email' && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(text)) fail('needs a valid address.')
    if (field.type === 'id' && !/^[a-z][a-z0-9-]{1,59}$/.test(text)) fail('is invalid.')
    if (field.type === 'url' && !validWebLink(text)) fail('must be an https:// link.')
    if (field.type === 'image' && !validWebLink(text) && !mediaPath.test(text) &&
        !/^assets\/[\w.-]+\.(?:jpg|jpeg|png|webp|svg)$/i.test(text)) fail('needs an upload, local asset or https:// address.')
  }
  return cleaned
}

export function validate(data) {
  if (!data || typeof data !== 'object') throw new Problem(400, 'No content received.')
  const clean = {}
  for (const [key, group] of Object.entries(schema)) clean[key] = validateObject(group.fields, data[key], group.label, key)
  const ids = new Set()
  for (const {id} of clean.projects.items) {
    if (ids.has(id) || !/^(bench|motor|brakes|bottling|weather|bearings|supervision|quality|greenhouse|waves|scheduling|compressors|avr|elevator|powerflow|work-[0-9a-f]{12})$/.test(id)) {
      throw new Problem(400, 'Duplicate or invalid project ID.')
    }
    ids.add(id)
  }
  for (const job of clean.experience.jobs) if (!ids.has(job.related)) job.related = ''
  return clean
}
