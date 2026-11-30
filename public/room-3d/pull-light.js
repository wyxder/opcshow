/* Desktop enhancement; the original switch remains the source of truth. */
(() => {
  const original = document.querySelector('#daynight')
  if (!original || document.querySelector('.pull-light')) return
  const desktop = matchMedia('(min-width: 1024px)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const lamp = document.createElement('div')
  lamp.className = 'pull-light'
  lamp.innerHTML = `
    <div class="pull-light-halo" aria-hidden="true"></div>
    <svg class="pull-light-shade" viewBox="0 0 80 58" aria-hidden="true">
      <path class="lamp-stem" d="M40 2v10" />
      <path class="lamp-cap" d="M31 14q0-7 9-7t9 7" />
      <path class="lamp-shell" d="M23 16Q40 10 57 16L70 41Q40 52 10 41Z" />
      <ellipse class="lamp-rim" cx="40" cy="41" rx="30" ry="7" />
      <path class="lamp-bulb" d="M32 42q0 12 8 12t8-12" />
      <path class="lamp-shine" d="M27 20l-7 15" />
    </svg>
    <div class="pull-light-cord" aria-hidden="true"></div>
    <button type="button" class="pull-light-handle" aria-describedby="pull-light-hint">
      <span class="pull-light-grip" aria-hidden="true"></span>
    </button>
    <div class="pull-light-hint" id="pull-light-hint"><strong></strong><span>向下拉绳 · 也可点击</span></div>
    <span class="pull-light-status" role="status" aria-live="polite"></span>`
  original.after(lamp)
  original.classList.add('pull-light-original')
  const handle = lamp.querySelector('button')
  const hint = lamp.querySelector('.pull-light-hint strong')
  const status = lamp.querySelector('.pull-light-status')
  let start = null
  let distance = 0
  let moved = false
  let suppressClick = false
  let feedbackTimer
  const isNight = () => document.body.classList.contains('night')
  const sync = () => {
    lamp.classList.toggle('is-night', isNight())
    handle.setAttribute('aria-label', isNight() ? '拉绳开灯，切换到白天' : '拉绳关灯，切换到夜晚')
    handle.setAttribute('aria-pressed', String(isNight()))
    if (start === null) hint.textContent = isNight() ? '拉一下，天亮了' : '拉一下，晚安啦'
  }
  const toggle = () => {
    if (!desktop.matches) return
    original.click()
    sync()
    status.textContent = isNight() ? '已关灯，夜晚模式' : '已开灯，白天模式'
    hint.textContent = isNight() ? '晚安，夜色已开启' : '早安，阳光已回来'
    lamp.classList.remove('just-switched')
    void lamp.offsetWidth
    lamp.classList.add('just-switched')
    clearTimeout(feedbackTimer)
    feedbackTimer = setTimeout(() => { lamp.classList.remove('just-switched'); sync() }, 1700)
  }
  const reset = () => {
    start = null
    distance = 0
    lamp.classList.remove('is-pulling', 'is-armed')
    lamp.style.setProperty('--pull', '0px')
    sync()
  }
  const cancel = () => { suppressClick = true; reset() }
  handle.addEventListener('pointerdown', (event) => {
    if (!desktop.matches || event.button !== 0 || !event.isPrimary) return
    clearTimeout(feedbackTimer)
    lamp.classList.remove('just-switched')
    start = event.clientY
    moved = false
    suppressClick = false
    handle.setPointerCapture(event.pointerId)
    lamp.classList.add('is-pulling')
  })
  handle.addEventListener('pointermove', (event) => {
    if (start === null) return
    const delta = event.clientY - start
    if (Math.abs(delta) > 5) moved = true
    distance = Math.max(0, Math.min(72, delta * .8))
    lamp.style.setProperty('--pull', `${distance}px`)
    lamp.classList.toggle('is-armed', distance >= 32)
    hint.textContent = distance >= 32 ? (isNight() ? '松手开灯 · 白天' : '松手关灯 · 夜晚') : '再向下拉一点…'
  })
  handle.addEventListener('pointerup', (event) => {
    if (start === null) return
    const activate = distance >= 32
    suppressClick = moved
    reset()
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId)
    if (activate) toggle()
  })
  handle.addEventListener('click', (event) => {
    // A completed drag generates a click too. Keyboard activation has detail 0.
    if (suppressClick && event.detail !== 0) { suppressClick = false; return }
    toggle()
  })
  handle.addEventListener('pointercancel', cancel)
  handle.addEventListener('lostpointercapture', () => { if (start !== null) cancel() })
  handle.addEventListener('keydown', (event) => { if (event.key === 'Escape') cancel() })
  window.addEventListener('blur', cancel)
  desktop.addEventListener('change', cancel)
  reduced.addEventListener('change', reset)
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] })
  sync()
})()
