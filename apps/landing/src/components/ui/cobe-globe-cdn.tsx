"use client"

import { useEffect, useRef, useCallback, useState } from "react"
import createGlobe from "cobe"

type RGB = [number, number, number]

export interface CdnMarker {
  id: string
  location: [number, number]
  region: string
}

export interface CdnArc {
  id: string
  from: [number, number]
  to: [number, number]
  /** Fixed tag shown above the arc ("" for none); without it the arc shows a live req/s figure. */
  label?: string
}

interface GlobeCdnProps {
  markers?: CdnMarker[]
  arcs?: CdnArc[]
  className?: string
  speed?: number
  /** Starting rotation in radians; 0 faces the Americas. */
  phi?: number
  baseColor?: RGB
  markerColor?: RGB
  arcColor?: RGB
  glowColor?: RGB
  /** Ink for the pyramids and the tags. */
  ink?: string
  /** Tilt toward the viewer, in radians. */
  theta?: number
  /** Show the pyramid and tag over each marker and arc. */
  labels?: boolean
  /** A marker to swell briefly; a new `at` (any changing number) swells it again. */
  pulse?: { id: string; at: number }
}

const defaultMarkers: CdnMarker[] = [
  { id: "cdn-iad", location: [38.95, -77.45], region: "iad1" },
  { id: "cdn-sfo", location: [37.62, -122.38], region: "sfo1" },
  { id: "cdn-cdg", location: [49.01, 2.55], region: "cdg1" },
  { id: "cdn-hnd", location: [35.55, 139.78], region: "hnd1" },
  { id: "cdn-syd", location: [-33.95, 151.18], region: "syd1" },
  { id: "cdn-gru", location: [-23.43, -46.47], region: "gru1" },
  { id: "cdn-sin", location: [1.36, 103.99], region: "sin1" },
  { id: "cdn-arn", location: [59.65, 17.93], region: "arn1" },
  { id: "cdn-dub", location: [53.43, -6.25], region: "dub1" },
  { id: "cdn-bom", location: [19.09, 72.87], region: "bom1" },
]

const defaultArcs: CdnArc[] = [
  { id: "cdn-arc-1", from: [38.95, -77.45], to: [49.01, 2.55] },
  { id: "cdn-arc-2", from: [37.62, -122.38], to: [35.55, 139.78] },
  { id: "cdn-arc-3", from: [49.01, 2.55], to: [1.36, 103.99] },
  { id: "cdn-arc-4", from: [38.95, -77.45], to: [-23.43, -46.47] },
  { id: "cdn-arc-5", from: [35.55, 139.78], to: [-33.95, 151.18] },
  { id: "cdn-arc-6", from: [49.01, 2.55], to: [19.09, 72.87] },
]

export function GlobeCdn({
  markers = defaultMarkers,
  arcs = defaultArcs,
  className = "",
  speed = 0.003,
  phi: startPhi = 0,
  baseColor = [1, 1, 1],
  markerColor = [0, 0, 0],
  arcColor = [0, 0, 0],
  glowColor = [0.94, 0.93, 0.91],
  ink = "#000",
  theta: startTheta = 0.2,
  labels = true,
  pulse,
}: GlobeCdnProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointerInteracting = useRef<{ x: number; y: number } | null>(null)
  const dragOffset = useRef({ phi: 0, theta: 0 })
  const phiOffsetRef = useRef(0)
  const thetaOffsetRef = useRef(0)
  const isPausedRef = useRef(false)
  const pulseRef = useRef<{ id: string; t0: number } | null>(null)

  useEffect(() => {
    if (pulse) pulseRef.current = { id: pulse.id, t0: performance.now() }
  }, [pulse])
  const live = arcs.some((a) => !a.label)
  const [traffic, setTraffic] = useState<Record<string, number>>(() =>
    Object.fromEntries(arcs.map((a, i) => [a.id, [420, 380, 290, 185, 156, 134][i] || 100]))
  )

  useEffect(() => {
    if (!live) return
    const interval = setInterval(() => {
      setTraffic((data) =>
        Object.fromEntries(
          Object.entries(data).map(([id, v]) => [id, Math.max(50, v + Math.floor(Math.random() * 21) - 10)])
        )
      )
    }, 250)
    return () => clearInterval(interval)
  }, [live])

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    pointerInteracting.current = { x: e.clientX, y: e.clientY }
    if (canvasRef.current) canvasRef.current.style.cursor = "grabbing"
    isPausedRef.current = true
  }, [])

  const handlePointerUp = useCallback(() => {
    if (pointerInteracting.current !== null) {
      phiOffsetRef.current += dragOffset.current.phi
      thetaOffsetRef.current += dragOffset.current.theta
      dragOffset.current = { phi: 0, theta: 0 }
    }
    pointerInteracting.current = null
    if (canvasRef.current) canvasRef.current.style.cursor = "grab"
    isPausedRef.current = false
  }, [])

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (pointerInteracting.current !== null) {
        dragOffset.current = {
          phi: (e.clientX - pointerInteracting.current.x) / 300,
          theta: (e.clientY - pointerInteracting.current.y) / 1000,
        }
      }
    }
    window.addEventListener("pointermove", handlePointerMove, { passive: true })
    window.addEventListener("pointerup", handlePointerUp, { passive: true })
    return () => {
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("pointerup", handlePointerUp)
    }
  }, [handlePointerUp])

  const colorKey = JSON.stringify([baseColor, markerColor, arcColor, glowColor])

  useEffect(() => {
    if (!canvasRef.current) return
    const canvas = canvasRef.current
    const [base, marker, arc, glow] = JSON.parse(colorKey) as RGB[]
    let globe: ReturnType<typeof createGlobe> | null = null
    let animationId: number
    let ro: ResizeObserver | null = null
    let phi = startPhi

    function init() {
      const width = canvas.offsetWidth
      if (width === 0 || globe) return

      globe = createGlobe(canvas, {
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        width, height: width,
        phi: startPhi, theta: startTheta, dark: 0, diffuse: 1.5,
        mapSamples: 16000, mapBrightness: 10,
        baseColor: base,
        markerColor: marker,
        glowColor: glow,
        markerElevation: 0.02,
        markers: markers.map((m) => ({ location: m.location, size: 0.012, id: m.id })),
        arcs: arcs.map((a) => ({ from: a.from, to: a.to, id: a.id })),
        arcColor: arc,
        arcWidth: 0.5, arcHeight: 0.25, opacity: 0.7,
      })
      const PULSE_MS = 1400
      function animate() {
        if (!isPausedRef.current) phi += speed
        globe!.update({
          phi: phi + phiOffsetRef.current + dragOffset.current.phi,
          theta: startTheta + thetaOffsetRef.current + dragOffset.current.theta,
        })
        const p = pulseRef.current
        if (p) {
          const t = Math.min((performance.now() - p.t0) / PULSE_MS, 1)
          const swell = Math.sin(Math.PI * t) * 0.03
          globe!.update({
            markers: markers.map((m) => ({ location: m.location, size: 0.012 + (m.id === p.id ? swell : 0), id: m.id })),
          })
          if (t >= 1) pulseRef.current = null
        }
        animationId = requestAnimationFrame(animate)
      }
      animate()
      setTimeout(() => canvas && (canvas.style.opacity = "1"))
    }

    if (canvas.offsetWidth > 0) {
      init()
    } else {
      ro = new ResizeObserver((entries) => {
        if (entries[0]?.contentRect.width > 0) {
          ro?.disconnect()
          init()
        }
      })
      ro.observe(canvas)
    }

    return () => {
      ro?.disconnect()
      if (animationId) cancelAnimationFrame(animationId)
      if (globe) globe.destroy()
    }
  }, [markers, arcs, speed, startPhi, startTheta, colorKey])

  const pyramidFaceStyle = (nth: number): React.CSSProperties => {
    const transforms = [
      "rotateY(0deg) translateZ(4px) rotateX(19.5deg)",
      "rotateY(120deg) translateZ(4px) rotateX(19.5deg)",
      "rotateY(240deg) translateZ(4px) rotateX(19.5deg)",
      "rotateX(-90deg) rotateZ(60deg) translateY(4px)",
    ]
    const mix = [100, 80, 60, 90]
    return {
      position: "absolute", left: -0.5, top: 0,
      width: 0, height: 0,
      borderLeft: "6.5px solid transparent",
      borderRight: "6.5px solid transparent",
      borderBottom: `13px solid color-mix(in oklab, ${ink} ${mix[nth]}%, white)`,
      transformOrigin: "center bottom",
      transform: transforms[nth],
    }
  }

  return (
    <div className={`relative aspect-square select-none ${className}`}>
      <style>{`
        @keyframes pyramid-spin {
          0% { transform: rotateX(20deg) rotateY(0deg); }
          100% { transform: rotateX(20deg) rotateY(360deg); }
        }
      `}</style>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        style={{
          width: "100%", height: "100%", cursor: "grab", opacity: 0,
          transition: "opacity 1.2s ease", borderRadius: "50%", touchAction: "none",
        }}
      />
      {labels && markers.map((m) => (
        <div
          key={m.id}
          style={{
            position: "absolute",
            positionAnchor: `--cobe-${m.id}`,
            bottom: "anchor(top)",
            left: "anchor(center)",
            translate: "-50% 0",
            display: "flex",
            flexDirection: "column" as const,
            alignItems: "center",
            gap: 6,
            pointerEvents: "none" as const,
            opacity: `var(--cobe-visible-${m.id}, 0)`,
            filter: `blur(calc((1 - var(--cobe-visible-${m.id}, 0)) * 8px))`,
            transition: "opacity 0.3s, filter 0.3s",
          }}
        >
          <div style={{
            width: 12, height: 12, position: "relative",
            transformStyle: "preserve-3d" as const,
            animation: "pyramid-spin 4s linear infinite",
          }}>
            {[0, 1, 2, 3].map((n) => (
              <div key={n} style={pyramidFaceStyle(n)} />
            ))}
          </div>
          <span style={{
            fontFamily: "var(--font-mono, monospace)", fontSize: "0.6rem", color: ink,
            background: "#fff", padding: "2px 6px", borderRadius: 3,
            letterSpacing: "0.05em", whiteSpace: "nowrap" as const,
            boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
          }}>{m.region}</span>
        </div>
      ))}
      {labels && arcs.filter((a) => a.label !== "").map((a) => (
        <div
          key={a.id}
          style={{
            position: "absolute",
            positionAnchor: `--cobe-arc-${a.id}`,
            bottom: "anchor(top)",
            left: "anchor(center)",
            translate: "-50% 0",
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "0.55rem",
            color: "#fff",
            background: ink,
            padding: "3px 8px",
            borderRadius: 4,
            whiteSpace: "nowrap" as const,
            pointerEvents: "none" as const,
            opacity: `var(--cobe-visible-arc-${a.id}, 0)`,
            filter: `blur(calc((1 - var(--cobe-visible-arc-${a.id}, 0)) * 8px))`,
            transition: "opacity 0.3s, filter 0.3s",
          }}
        >
          {a.label ?? `${traffic[a.id] ?? 100}k req/s`}
        </div>
      ))}
    </div>
  )
}
