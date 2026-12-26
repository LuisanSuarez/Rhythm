type Point = [number, number]
type Band = { left: number; right: number; top: number; height: number }

// Trace the top edge forward, then the bottom edge backward. Round each turn
// with a short quadratic curve, including the inside corners between weekdays.
export function outline(bands: Band[]) {
  const top: Point[] = [],
    bottom: Point[] = []
  for (const b of bands) {
    top.push([b.left, b.top], [b.right, b.top])
    bottom.push([b.left, b.top + b.height], [b.right, b.top + b.height])
  }
  const points = top.concat(bottom.reverse())
  function toward([x, y]: Point, [u, v]: Point) {
    return [
      x + Math.sign(u - x) * Math.min(9, Math.abs(u - x) / 2),
      y + Math.sign(v - y) * Math.min(9, Math.abs(v - y) / 2),
    ]
  }
  return (
    points
      .map((p, i) => {
        const before = toward(p, points.at(i - 1)!)
        const after = toward(p, points[(i + 1) % points.length])
        return (i ? 'L' : 'M') + before + 'Q' + p + ' ' + after
      })
      .join('') + 'Z'
  )
}
