import { useRef, useEffect, useState, useCallback } from 'react'

// A canvas "scratch to reveal" surface. Children render underneath; the canvas
// paints a festive foil on top that the user scratches away with mouse/touch.
// When ~55% is cleared we auto-reveal the rest and call onRevealed once.
export default function ScratchCard({ width, height, children, onRevealed, foilLabel = 'Scratch to reveal 🎁' }) {
  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const drawing = useRef(false)
  const revealed = useRef(false)
  const [done, setDone] = useState(false)

  // Paint the foil to look like a wrapped gift: deep-red satin paper, a soft
  // sheen, a gold ribbon cross with a bow knot in the middle, a dusting of
  // snow, and a hint pill. It should read as "a present", not loose stripes.
  const paintFoil = useCallback((ctx, w, h) => {
    // red satin paper with a vertical sheen
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#e23b43')
    g.addColorStop(0.5, '#c21f2e')
    g.addColorStop(1, '#951228')
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    // diagonal satin sheen band
    ctx.save()
    const sheen = ctx.createLinearGradient(0, 0, w, h)
    sheen.addColorStop(0, 'rgba(255,255,255,0)')
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.14)')
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.14)')
    sheen.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = sheen
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
    // subtle snow dusting
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = Math.random() * 1.6 + 0.4
      ctx.globalAlpha = 0.3 + Math.random() * 0.5
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }
    ctx.globalAlpha = 1

    // ---- gold ribbon cross ----
    const band = 20
    const gold = (x0, y0, x1, y1) => {
      const lg = ctx.createLinearGradient(x0, y0, x1, y1)
      lg.addColorStop(0, '#fde68a'); lg.addColorStop(0.5, '#f59e0b'); lg.addColorStop(1, '#b45309')
      return lg
    }
    ctx.fillStyle = gold(w / 2 - band, 0, w / 2 + band, 0)
    ctx.fillRect(w / 2 - band / 2, 0, band, h)
    ctx.fillStyle = gold(0, h / 2 - band, 0, h / 2 + band)
    ctx.fillRect(0, h / 2 - band / 2, w, band)
    // ribbon highlight lines
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(w / 2 - band / 2 + 3, 0); ctx.lineTo(w / 2 - band / 2 + 3, h); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, h / 2 - band / 2 + 3); ctx.lineTo(w, h / 2 - band / 2 + 3); ctx.stroke()

    // ---- bow knot at the centre ----
    const cx = w / 2, cy = h / 2
    const bowFill = () => {
      const bg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34)
      bg.addColorStop(0, '#fde68a'); bg.addColorStop(1, '#d97706')
      return bg
    }
    ctx.fillStyle = bowFill()
    // left loop
    ctx.beginPath(); ctx.ellipse(cx - 20, cy, 18, 12, -0.5, 0, Math.PI * 2); ctx.fill()
    // right loop
    ctx.beginPath(); ctx.ellipse(cx + 20, cy, 18, 12, 0.5, 0, Math.PI * 2); ctx.fill()
    // loop shadows
    ctx.fillStyle = 'rgba(146,64,14,0.35)'
    ctx.beginPath(); ctx.ellipse(cx - 20, cy, 9, 6, -0.5, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.ellipse(cx + 20, cy, 9, 6, 0.5, 0, Math.PI * 2); ctx.fill()
    // ribbon tails
    ctx.fillStyle = bowFill()
    ctx.beginPath()
    ctx.moveTo(cx - 6, cy + 4); ctx.lineTo(cx - 18, cy + 26); ctx.lineTo(cx - 8, cy + 24); ctx.closePath(); ctx.fill()
    ctx.beginPath()
    ctx.moveTo(cx + 6, cy + 4); ctx.lineTo(cx + 18, cy + 26); ctx.lineTo(cx + 8, cy + 24); ctx.closePath(); ctx.fill()
    // centre knot
    ctx.fillStyle = '#f59e0b'
    ctx.beginPath()
    ctx.roundRect ? ctx.roundRect(cx - 9, cy - 9, 18, 18, 5) : ctx.rect(cx - 9, cy - 9, 18, 18)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1
    ctx.stroke()

    // hint pill near the bottom
    ctx.font = '700 14px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const tw = ctx.measureText(foilLabel).width + 30
    ctx.fillStyle = 'rgba(17, 24, 39, 0.6)'
    const px = (w - tw) / 2, py = h - 30
    ctx.beginPath()
    ctx.roundRect ? ctx.roundRect(px, py, tw, 24, 12) : ctx.rect(px, py, tw, 24)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.98)'
    ctx.fillText(foilLabel, w / 2, h - 18)
  }, [foilLabel])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    const w = canvas.clientWidth, h = canvas.clientHeight
    canvas.width = w * dpr
    canvas.height = h * dpr
    const ctx = canvas.getContext('2d')
    ctx.scale(dpr, dpr)
    paintFoil(ctx, w, h)
  }, [paintFoil, width, height])

  const pct = () => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const { width: cw, height: ch } = canvas
    const data = ctx.getImageData(0, 0, cw, ch).data
    let clear = 0
    // sample every 32nd pixel's alpha for speed
    for (let i = 3; i < data.length; i += 32 * 4) if (data[i] === 0) clear++
    return clear / (data.length / (32 * 4))
  }

  const revealAll = useCallback(() => {
    if (revealed.current) return
    revealed.current = true
    setDone(true)
    onRevealed && onRevealed()
  }, [onRevealed])

  const scratch = useCallback((clientX, clientY) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const ctx = canvas.getContext('2d')
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(clientX - rect.left, clientY - rect.top, 26, 0, Math.PI * 2)
    ctx.fill()
    if (pct() > 0.5) revealAll()
  }, [revealAll])

  const onDown = (e) => { drawing.current = true; move(e) }
  const onUp = () => { drawing.current = false }
  const move = (e) => {
    if (!drawing.current) return
    const p = e.touches ? e.touches[0] : e
    scratch(p.clientX, p.clientY)
  }

  return (
    <div ref={wrapRef} className={`scratch-wrap ${done ? 'revealed' : ''}`}>
      {children}
      <canvas
        ref={canvasRef}
        className="scratch-canvas"
        onMouseDown={onDown}
        onMouseMove={move}
        onMouseUp={onUp}
        onMouseLeave={onUp}
        onTouchStart={onDown}
        onTouchMove={move}
        onTouchEnd={onUp}
      />
    </div>
  )
}
