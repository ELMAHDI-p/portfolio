'use strict'
{
  const form = document.querySelector('#login')
  const password = document.querySelector('#password')
  const show = document.querySelector('#reveal')
  const status = document.querySelector('#login-error')
  show.addEventListener('click', () => {
    const reveal = password.type === 'password'
    password.type = reveal ? 'text' : 'password'
    show.setAttribute('aria-pressed', reveal)
    show.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password')
  })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const submit = form.querySelector('[type=submit]')
    if (submit.disabled) return
    submit.disabled = true
    form.setAttribute('aria-busy', 'true')
    status.textContent = ''
    try {
      const reply = await fetch('/admin/login', {
        method: 'POST', headers: {'Content-Type':'application/json', 'X-Portfolio':'editor'},
        body: JSON.stringify({password: password.value})
      })
      const data = await reply.json()
      if (!reply.ok || !data.ok) throw new Error(data.error || 'Could not sign in.')
      password.value = ''
      if (form.closest('dialog')) {
        form.closest('dialog').close()
        document.dispatchEvent(new Event('signedin'))
      } else location.replace('/admin')
    } catch (err) {
      status.textContent = err.message
      password.focus()
      password.select()
    } finally {
      submit.disabled = false
      form.removeAttribute('aria-busy')
    }
  })
  const wave = document.querySelector('#waveA')
  if (wave) {
    const other = document.querySelector('#waveB')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    function draw(time) {
      const phase = time / 1550
      const curve = (height, offset) => {
        let d = ''
        for (let x = 0; x <= 560; x += 2) {
          const t = (x - 280) * Math.PI / 119
          const y = 280 + Math.sin(t - phase + offset) * height * (0.78 + .22 * Math.cos(t * .5))
          d += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1)
        }
        return d
      }
      wave.setAttribute('d', curve(142, 0))
      other.setAttribute('d', curve(84, 2.094))
      if (!reduced.matches) requestAnimationFrame(draw)
    }
    draw(0)
    reduced.addEventListener('change', () => { if (!reduced.matches) draw(0) })
  }
}
