import { useEffect, useRef, useState } from 'react'
import { db, alive } from '../db'
import { lookupBarcode } from '../off'
import type { Food } from '../types'
import { Screen } from './common'

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> }

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']

/** Native BarcodeDetector when the browser has it, otherwise ZXing compiled to WASM (bundled, works offline). */
async function makeDetector(): Promise<Detector> {
  const Native = (globalThis as unknown as { BarcodeDetector?: { new (o: unknown): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector
  if (Native?.getSupportedFormats) {
    try {
      const supported = await Native.getSupportedFormats()
      if (supported.includes('ean_13')) return new Native({ formats: FORMATS.filter((f) => supported.includes(f)) })
    } catch {
      /* fall through */
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
  })
  return new BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector
}

export function Scanner({
  onClose,
  onFound,
  onMissing,
}: {
  onClose: () => void
  onFound: (f: Food, stored: boolean) => void
  onMissing: (info: { barcode: string; name?: string; brand?: string }) => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('Apunta al código de barras')
  const [manual, setManual] = useState('')
  const done = useRef(false)

  async function resolve(code: string) {
    if (done.current) return
    done.current = true
    setStatus(`Código ${code}: buscando…`)
    try {
      const local = (await db.foods.where('barcode').equals(code).toArray()).find(alive)
      if (local) return onFound(local, true)
      const off = await lookupBarcode(code)
      if (off && !off.incomplete) {
        return onFound(
          {
            id: `off:${off.barcode}`,
            name: off.name,
            brand: off.brand,
            barcode: off.barcode,
            per100: off.per100,
            servingG: off.servingG,
            servingLabel: off.servingG ? 'ración' : undefined,
            source: 'off',
            updatedAt: 0,
            deleted: 0,
            dirty: 0,
          },
          false,
        )
      }
      onMissing({ barcode: code, name: off?.name, brand: off?.brand })
    } catch {
      // Wait before the scan loop may try again, so a flaky network is not hammered.
      setTimeout(() => (done.current = false), 3000)
      setStatus(navigator.onLine ? 'No se pudo consultar el producto. Reintentando…' : 'Sin conexión: no se puede buscar el código.')
    }
  }

  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador no permite usar la cámara aquí (hace falta HTTPS). Escribe el código a mano.')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      } catch {
        setError('No hay permiso para usar la cámara. Puedes escribir el código a mano.')
        return
      }
      if (stop) return stream.getTracks().forEach((t) => t.stop())
      const v = video.current!
      v.srcObject = stream
      await v.play().catch(() => {})
      let detector: Detector
      try {
        detector = await makeDetector()
      } catch {
        setError('No se pudo cargar el lector de códigos. Escribe el código a mano.')
        return
      }
      const tick = async () => {
        if (stop || done.current) return
        try {
          if (v.readyState >= 2) {
            const codes = await detector.detect(v)
            const hit = codes.find((c) => /^\d{8,14}$/.test(c.rawValue))
            if (hit) {
              navigator.vibrate?.(60)
              await resolve(hit.rawValue)
            }
          }
        } catch {
          /* keep trying */
        }
        timer = setTimeout(tick, 200)
      }
      void tick()
    })()
    return () => {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Screen title="Escanear código" onBack={onClose}>
      <div className="stack">
        {!error && (
          <div className="scanner">
            <video ref={video} playsInline muted aria-label="Vista de la cámara" />
            <div className="frame" aria-hidden />
          </div>
        )}
        <p className={error ? 'error' : 'muted small'} role="status" style={{ textAlign: 'center' }}>
          {error ?? status}
        </p>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            const c = manual.replace(/\D/g, '')
            if (c.length >= 8) {
              done.current = false
              void resolve(c)
            }
          }}
        >
          <input
            className="input num"
            inputMode="numeric"
            placeholder="O escribe el código (8-14 cifras)"
            aria-label="Código de barras"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
          />
          <button className="btn" type="submit" disabled={manual.replace(/\D/g, '').length < 8}>
            Buscar
          </button>
        </form>
      </div>
    </Screen>
  )
}
