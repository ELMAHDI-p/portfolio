import { readFileSync } from 'node:fs'
import { load } from 'cheerio'
import { schema, categories, validate } from './fields.mjs'

const template = readFileSync('dist/index.html', 'utf8')
const arrow = '<svg class="icon" aria-hidden="true"><use href="#i-up-right"/></svg>'

// Keep decorative SVG, icons and simulator controls when editing nearby text.
function direct(node, replacement) {
  const text = node.contents().toArray().find(n => n.type === 'text' && n.data.trim())
  if (!text) throw new Error('Missing text in ' + node.prop('outerHTML')?.slice(0, 60))
  if (replacement !== undefined) text.data = text.data.replace(/\S(?:[\s\S]*\S)?/, () => replacement)
  return text.data.trim()
}

function singles($, data) {
  const map = {
    profile: {
      first: 'h1 > span:first-child span', last: 'h1 > span:last-child span', status: '.status',
      lead: '.lead', location: '.instrument figcaption', photo: ['.portrait img', 'src'],
      alt: ['.portrait img', 'alt'], action: '.hero .primary'
    },
    contact: {
      email: '.email a', linkedin: ['.actions .secondary', 'href'], heading: '#contact h2',
      text: '#contact p', emailButton: '#contact .primary', linkedinButton: '.actions .secondary',
      mailTitle: '#mail-title', mailNote: '#mail-note', gmail: '.mail-apps a:first-child',
      outlook: '.mail-apps a:nth-child(2)', app: '.mail-apps a:last-child',
      copyright: 'footer span', back: 'footer a'
    },
    labels: {
      title: 'title', description: ['meta[name=description]', 'content'],
      navWork: '#nav a:nth-child(1)', navJobs: '#nav a:nth-child(2)', navAbout: '#nav a:nth-child(3)',
      navAwards: '#nav a:nth-child(4)', contact: '.contact-link', work: '#project-title',
      jobs: '#experience h2', about: '#about h2', education: '.about-intro h3',
      toolkit: '.skills h3', awards: '#credentials h2', search: ['#project-search', 'placeholder'],
      noResults: '.no-matches p', clear: '.no-matches button'
    },
    demos: {
      simulator: '#demo summary', scope: '.scope figcaption', single: '[data-phases="1"]',
      three: '[data-phases="3"]', frequency: '[for=frequency]:not(output)',
      build: '.description > details:not(#demo) summary', buildText: '.description > details:not(#demo) p',
      labs: '.labs > strong', sweep: 'label[for=load]'
    }
  }
  for (const key of ['all', ...categories]) map.labels[key] = '[data-filter=' + key + ']'
  for (const [index, name] of ['labA','labB','labC'].entries()) {
    const which = '.labs details:nth-of-type(' + (index + 1) + ') '
    map.demos[name] = which + 'summary'
    map.demos[name + 'Text'] = which + 'p'
  }
  const original = {}
  for (const [group, fields] of Object.entries(map)) {
    original[group] = {}
    for (const [key, binding] of Object.entries(fields)) {
      const [selector, attribute] = Array.isArray(binding) ? binding : [binding]
      const node = $(selector)
      if (!node.length || !schema[group].fields[key]) throw new Error('Unknown binding ' + key)
      original[group][key] = attribute ? node.attr(attribute) : direct(node.first())
      if (!data) continue
      const value = data[group][key]
      if (attribute) node.attr(attribute, value)
      else node.each((_, el) => direct($(el), value))
    }
  }
  return original
}

function sourceData() {
  const $ = load(template)
  const collect = (selector, read) => $(selector).toArray().map(el => read($(el)))
  const items = collect('.project', project => {
    const gallery = project.find('.gallery figure').toArray().map(el => ({
      src: $(el).find('img').attr('src'), alt: $(el).find('img').attr('alt'), caption: $(el).find('figcaption').text()
    }))
    const cover = project.find('.cover img')
    const ownCover = cover.attr('src') !== gallery[0].src || cover.attr('alt') !== gallery[0].alt
    return {
      id: project.find('.study').attr('id'), title: direct(project.find('h3 a')),
      organization: direct(project.find('.meta')), detail: project.find('.meta span').text(),
      categories: project.attr('data-category'), excerpt: project.find('.excerpt').text(),
      cover: ownCover ? cover.attr('src') : '', coverAlt: ownCover ? cover.attr('alt') : '', gallery,
      paragraphs: project.find('.description > p').toArray().map(el => {
        const copy = $(el).clone()
        const heading = copy.find('strong').remove().text()
        copy.find('b').each((_, b) => $(b).text('**' + $(b).text() + '**'))
        return {heading, body: copy.text().trim()}
      }),
      tags: project.find('.tags li').toArray().map(el => $(el).text()).join(', '),
      url: project.find('.post').attr('href') || '', linkText: project.find('.post').text()
    }
  })
  return validate({
    ...singles($), projects: {items},
    experience: {jobs: collect('.timeline article', item => ({
      company: item.find('h3').text(), time: item.find('time').text(), role: item.find('.role').text(),
      description: item.find('p:last-child').text(), related: item.find('a').attr('href')?.slice(1) || ''
    }))},
    about: {
      bio: collect('.about-intro > p', el => ({body: el.text()})),
      schools: collect('.education strong', el => ({name: el.text(), degree: el.next().text()}))
    },
    skills: {skills: collect('.skills dl div', el => ({title: el.find('dt').text(), detail: el.find('dd').text()}))},
    certificates: {awards: collect('#credentials article', el => ({
      title: el.find('h3').text(), issuer: el.find('p').text(), time: el.find('time').text(),
      url: el.find('a').attr('href') || '', label: el.find('a').text()
    }))}
  })
}
export const initial = sourceData()

function projectList($, items) {
  const original = new Map($('.project').toArray().map(el => [$(el).find('.study').attr('id'), $(el)]))
  $('.project').remove()
  const list = $('.project-list')
  for (const entry of items) {
    const row = (original.get(entry.id) || original.get('motor')).clone()
    row.attr('data-category', entry.categories)
    row.find('.study').attr('id', entry.id)
    const link = row.find('h3 a').attr('href', '#' + entry.id)
    direct(link, entry.title)
    const meta = row.find('.meta').text(entry.organization)
    if (entry.detail) meta.append(' ', $('<span>').text(entry.detail))
    row.find('.excerpt').text(entry.excerpt)
    const first = entry.gallery[0]
    row.find('.cover img').attr({src: entry.cover || first.src, alt: entry.coverAlt || first.alt})
    const count = entry.gallery.length
    direct(row.find('.photos'), String(count))
    row.find('.photos').attr('aria-label', 'View ' + count + (count === 1 ? ' image of ' : ' images of ') + entry.title)
    const gallery = row.find('.gallery').empty()
    for (const photo of entry.gallery) {
      const zoom = $('<a class="zoom">').attr({'aria-label': 'Enlarge ' + photo.caption, href: photo.src})
      zoom.append($('<img loading="lazy">').attr({src: photo.src, alt: photo.alt}))
      gallery.append($('<figure>').append(zoom, $('<figcaption>').text(photo.caption)))
    }
    const story = row.find('.description')
    const marker = story.children('p').first()
    const lines = story.children('p')
    entry.paragraphs.forEach(({heading, body}, i) => {
      const line = $('<p>').append($('<strong>').text(heading), ' ')
      if (lines.eq(i).attr('class')) line.attr('class', lines.eq(i).attr('class'))
      // The only formatting accepted from the editor is paired bold markers.
      const chunks = body.split(/\*\*([^*]+)\*\*/g)
      chunks.forEach((chunk, j) => {
        if (j % 2) line.append($('<b>').text(chunk))
        else line.append($('<span>').text(chunk).contents())
      })
      marker.before(line)
    })
    lines.remove()
    story.children('.tags, .post').remove()
    const tags = entry.tags.split(',').map(t => t.trim()).filter(Boolean)
    if (tags.length) {
      const ul = $('<ul class="tags">')
      for (const tag of tags) ul.append($('<li>').text(tag))
      story.append(ul)
    }
    if (entry.url) story.append($('<a class="post" target="_blank" rel="noopener noreferrer">')
      .attr('href', entry.url).text(entry.linkText || 'Open project'))
    list.append(row)
  }
}

function resume($, data) {
  const timeline = $('.timeline').empty()
  for (const job of data.experience.jobs) {
    const title = $('<h3>').text(job.company)
    if (job.related) title.empty().append($('<a class="related">').attr({
      href: '#' + job.related, 'aria-label': job.company + ', ' + job.time + ', view project'
    }).text(job.company).append(' ', arrow))
    timeline.append($('<article>').append($('<time>').text(job.time), $('<div>').append(title,
      $('<p class="role">').text(job.role), $('<p>').text(job.description))))
  }
  $('.about-intro > p').remove()
  for (const line of data.about.bio) $('.about-intro h3').before($('<p>').text(line.body))
  const education = $('.education').empty()
  for (const school of data.about.schools) education.append($('<strong>').text(school.name), $('<span>').text(school.degree))
  const skills = $('.skills dl').empty()
  for (const group of data.skills.skills) skills.append($('<div>').append($('<dt>').text(group.title), $('<dd>').text(group.detail)))
  $('#credentials article').remove()
  for (const item of data.certificates.awards) {
    const body = $('<div>').append($('<h3>').text(item.title), $('<p>').text(item.issuer))
    if (item.url) body.append($('<a rel="noopener noreferrer">').attr('href', item.url).text(item.label || 'Verify certificate').append(' ', arrow))
    const time = $('<time>').text(item.time)
    const date = Date.parse(item.time + ' UTC')
    if (Number.isFinite(date)) time.attr('datetime', new Date(date).toISOString().slice(0,10))
    $('#credentials').append($('<article>').append(time, body))
  }
}

export function render(data, preview = false) {
  const $ = load(template)
  singles($, data)
  const {first, last, photo} = data.profile
  $('.brand').attr('aria-label', first + ' ' + last + ' home')
  if (photo !== initial.profile.photo) $('.portrait img').addClass('custom-portrait')
  const {email} = data.contact
  const encoded = encodeURIComponent(email)
  $('.email a, .mail-apps a:last-child').attr('href', 'mailto:' + email.replaceAll('%', '%25'))
  $('.mail-address input').attr({value: email, 'aria-label': first + '’s email address'})
  $('#contact .primary, .mail-apps a:first-child').attr('href', 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encoded)
  $('.mail-apps a:nth-child(2)').attr('href', 'https://outlook.live.com/mail/0/deeplink/compose?to=' + encoded)
  projectList($, data.projects.items)
  resume($, data)
  if (preview) {
    $('[src], [href]').each((_, el) => {
      for (const attr of ['src', 'href']) {
        const value = $(el).attr(attr)
        if (value && /^(assets\/|styles\.css|script\.js)/.test(value)) $(el).attr(attr, '/' + value)
      }
    })
  }
  return $.html()
}
