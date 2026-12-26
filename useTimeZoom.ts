import { useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { clamp } from './calendar'

export const timeInset = 10 // Space above the first and below the last time label.

export function useTimeZoom(
  scroll: RefObject<HTMLDivElement | null>,
  cancelDrag: RefObject<() => void>,
  hours: number,
) {
  const [hour, setHour] = useState(48)
  const pendingTop = useRef<number | null>(null)

  // Apply the scroll offset after the taller grid exists, before it is painted.
  useLayoutEffect(() => {
    if (pendingTop.current === null) return
    scroll.current!.scrollTop = pendingTop.current
    pendingTop.current = null
  }, [hour])

  useLayoutEffect(() => {
    const el = scroll.current!
    const header = el.querySelector<HTMLElement>('.week-head')!
    let scale = 0
    let minimum = 0
    let pinch: { distance: number; scale: number; time: number } | undefined
    let safari: { scale: number; time: number; y: number } | undefined

    function measure() {
      const fit =
        (el.getBoundingClientRect().height - header.getBoundingClientRect().height - 2 * timeInset) / hours
      const atMinimum = scale === minimum
      minimum = Math.max(1, fit)
      scale = atMinimum ? minimum : Math.max(minimum, scale)
      setHour(scale)
    }
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(el)
    observer.observe(header)

    const offset = (y: number) => Math.max(0, y - header.getBoundingClientRect().bottom - timeInset)
    const timeAt = (y: number) => ((pendingTop.current ?? el.scrollTop) + offset(y)) / scale
    function zoom(next: number, time: number, y: number) {
      cancelDrag.current()
      const height = clamp(next, minimum, Math.max(220, minimum * 2))
      if (height === scale) return
      scale = height
      pendingTop.current = Math.max(0, time * height - offset(y))
      setHour(height)
    }

    // Chromium and Firefox expose a trackpad pinch as a control-wheel event.
    function wheel(e: WheelEvent) {
      if (!e.ctrlKey) return
      e.preventDefault()
      if (pinch || safari) return
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
      zoom(scale * Math.exp(-delta / 100), timeAt(e.clientY), e.clientY)
    }

    function touch(e: TouchEvent) {
      if (e.touches.length < 2) {
        pinch = undefined
        return
      }
      e.preventDefault()
      cancelDrag.current()
      const [a, b] = [e.touches[0], e.touches[1]]
      const distance = Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
      const y = (a.clientY + b.clientY) / 2
      if (e.type === 'touchstart' || !pinch) {
        pinch = { distance, scale, time: timeAt(y) }
      } else {
        zoom((pinch.scale * distance) / pinch.distance, pinch.time, y)
      }
    }

    // Safari on macOS sends cumulative gesture scales instead of wheel deltas.
    function gesture(event: Event) {
      event.preventDefault()
      const e = event as Event & { scale: number; clientY: number }
      if (event.type === 'gestureend') {
        safari = undefined
      } else if (!pinch && event.type === 'gesturestart') {
        cancelDrag.current()
        const y = e.clientY || el.getBoundingClientRect().top + el.clientHeight / 2
        safari = { scale, time: timeAt(y), y }
      } else if (!pinch && safari && Number.isFinite(e.scale)) {
        zoom(safari.scale * e.scale, safari.time, safari.y)
      }
    }

    const controller = new AbortController()
    const options = { passive: false, signal: controller.signal }
    el.addEventListener('wheel', wheel, options)
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const)
      el.addEventListener(type, touch, options)
    for (const type of ['gesturestart', 'gesturechange', 'gestureend'])
      el.addEventListener(type, gesture, options)
    return () => {
      controller.abort()
      observer.disconnect()
      cancelDrag.current()
    }
  }, [scroll, cancelDrag, hours])
  return hour
}
