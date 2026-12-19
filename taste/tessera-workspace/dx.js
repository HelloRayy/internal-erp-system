/* Taste Canvas DX Addon:
   Inside component is always interactive; drag piece via its name bar (.tc-bar) or 8px border edge. */
;(() => {
  'use strict'

  const EDGE = 8
  const CSS = `
.tc-bar{cursor:grab}
.tc-bar:active{cursor:grabbing}
.tc-frame.tdx-edge{cursor:move !important}
`

  function init() {
    if (new URLSearchParams(location.search).has('solo')) return

    const style = document.createElement('style')
    style.textContent = CSS
    document.head.append(style)

    // Hook into existing Reset button in .fc-toolbar / .tc-controls to also reset piece positions
    let resetting = false
    const storageKey = `taste-canvas:v2:${location.pathname}`
    window.addEventListener('pagehide', () => {
      if (resetting) {
        try {
          localStorage.removeItem(storageKey)
        } catch {}
      }
    })
    window.addEventListener(
      'click',
      (e) => {
        const btn = e.target instanceof Element ? e.target.closest('.fc-toolbar button, .tc-controls button') : null
        if (btn && btn.textContent.trim() === 'Reset') {
          e.preventDefault()
          e.stopImmediatePropagation()
          resetting = true
          try {
            localStorage.removeItem(storageKey)
          } catch {}
          location.reload()
        }
      },
      true
    )

    function isOnEdge(frame, clientX, clientY) {
      const r = frame.getBoundingClientRect()
      return (
        clientX - r.left <= EDGE ||
        r.right - clientX <= EDGE ||
        clientY - r.top <= EDGE ||
        r.bottom - clientY <= EDGE
      )
    }

    let lastEdgeFrame = null
    window.addEventListener('pointermove', (e) => {
      const frame = e.target instanceof Element ? e.target.closest('.tc-frame') : null
      if (lastEdgeFrame && lastEdgeFrame !== frame) {
        lastEdgeFrame.classList.remove('tdx-edge')
        lastEdgeFrame = null
      }
      if (frame && isOnEdge(frame, e.clientX, e.clientY)) {
        frame.classList.add('tdx-edge')
        lastEdgeFrame = frame
      } else if (frame) {
        frame.classList.remove('tdx-edge')
      }
    })

    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return
        const target = e.target instanceof Element ? e.target : null
        if (!target) return

        const nameBar = target.closest('.tc-bar')
        if (nameBar && !target.closest('.tc-handle, .tc-name')) {
          const handle = nameBar.querySelector('.tc-handle')
          if (handle) {
            handle.dispatchEvent(
              new PointerEvent('pointerdown', {
                bubbles: true,
                cancelable: true,
                pointerId: e.pointerId,
                pointerType: e.pointerType,
                clientX: e.clientX,
                clientY: e.clientY,
                button: e.button,
                buttons: e.buttons
              })
            )
            return
          }
        }

        const frame = target.closest('.tc-frame')
        if (frame && isOnEdge(frame, e.clientX, e.clientY)) {
          const handle = frame.closest('.tc-item')?.querySelector('.tc-handle')
          if (handle) {
            e.preventDefault()
            e.stopPropagation()
            handle.dispatchEvent(
              new PointerEvent('pointerdown', {
                bubbles: true,
                cancelable: true,
                pointerId: e.pointerId,
                pointerType: e.pointerType,
                clientX: e.clientX,
                clientY: e.clientY,
                button: e.button,
                buttons: e.buttons
              })
            )
          }
        }
      },
      true
    )
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
})()
