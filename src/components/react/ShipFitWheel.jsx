import React from 'react'
import wasmUrl from '@eveshipfit/dogma-engine/esf_dogma_engine_bg.wasm?url'
import imagesUrl from '@eveshipfit/images/dist/images.dat?url'
import sdeUrl from '@eveshipfit/sde/dist/sde.dat?url'
import textsUrl from '@eveshipfit/sde/dist/texts.dat?url'
import '@eveshipfit/ui-ingame/theme.css'
import { createEngine } from '@eveshipfit/fitting'
import { loadImages } from '@eveshipfit/images'
import { loadSde, loadTexts } from '@eveshipfit/sde-loader' 
import { Esi } from '@eveshipfit/esi'
import { EveShipFitProvider, ImagesProvider, TextsProvider, useAttribute } from '@eveshipfit/react-hooks' 
import { FittingWheel, ShipStatistics } from '@eveshipfit/ui-ingame' 


let enginePromise = null
function getEngine() {
  if (!enginePromise) {
    const esi = new Esi({ userAgent: 'SocketKill/1.0 (Dex; +https://socketkill.com)' })
    enginePromise = Promise.all([
      loadSde({ url: sdeUrl }).then((sde) => createEngine(sde, { wasm: wasmUrl, esi })),
      loadImages({ url: imagesUrl }, { baseUrl: '/esf-images/' }),
      loadTexts({ url: textsUrl }), 
    ])
      .then(([engine, images, texts]) => ({ engine, images, texts })) 
      .catch((err) => {
        enginePromise = null
        throw err
      })
  }
  return enginePromise
}

const EXPORT_LABEL = 'EFT export'

function EftExportButton({ engine, fit }) {
  const [label, setLabel] = React.useState(EXPORT_LABEL)
  const timerRef = React.useRef(null)

  React.useEffect(() => () => clearTimeout(timerRef.current), [])

  const handleClick = React.useCallback(() => {
    const flash = (message) => {
      clearTimeout(timerRef.current)
      setLabel(message)
      timerRef.current = setTimeout(() => setLabel(EXPORT_LABEL), 2000)
    }

    const eft = engine.saveText(fit, 'eft')
    if (!eft) {
      console.error('[ShipFitWheel] fit could not be written as EFT')
      flash('Export failed')
      return
    }

    navigator.clipboard.writeText(eft)
      .then(() => flash('Copied'))
      .catch((err) => {
        console.error('[ShipFitWheel] copy failed', err)
        flash('Copy failed')
      })
  }, [engine, fit])

  return (
    <button type="button" className="fit-export" onClick={handleClick}>{label}</button>
  )
}

const whole = ({ value }) => Math.floor(value ?? 0).toLocaleString()

function KeyStats() {
  const ehp = useAttribute('ehp')
  const dps = useAttribute('damagePerSecondWithoutReload')

  return (
    <dl className="fit-key">
      <div><dt>Effective HP</dt><dd>{whole(ehp)}</dd></div>
      <div><dt>DPS</dt><dd>{whole(dps)}</dd></div>
    </dl>
  )
}

/** Holds the wheel's place, so the ship keeps its position while the fit loads or if it fails. */
function EmptyWheel({ message }) {
  return (
    <div className="fit-layout">
      <div className="fit-wheel-ring" />
      <p className="fit-side fit-status">{message}</p>
    </div>
  )
}

export default function ShipFitWheel({ killID, killmailHash }) {
  const [state, setState] = React.useState({ status: 'loading' })

  React.useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    getEngine()
      .then(async ({ engine, images, texts }) => { 
        const fit = await engine.loadLink(`killmail:${killID}/${killmailHash}`)
        if (!fit) throw new Error('Killmail fit could not be loaded')
        if (!cancelled) {
          setState({ status: 'ready', engine, images, texts, fit, store: engine.createFit(fit) }) 
        }
      })
      .catch((err) => {
        console.error('[ShipFitWheel]', err)
        if (!cancelled) setState({ status: 'error' })
      })

    return () => { cancelled = true }
  }, [killID, killmailHash])

  if (state.status === 'loading') return <EmptyWheel message="Loading fit…" />
  if (state.status === 'error') return <EmptyWheel message="Fit unavailable" />

  const { engine, images, texts, fit, store } = state 
  return (
    <ImagesProvider images={images}>
      <TextsProvider texts={texts}>
        <EveShipFitProvider key={killID} engine={engine} fit={store}>
          <div className="fit-layout">
            <div className="fit-wheel-ring">
              <FittingWheel readOnly />
            </div>
            <div className="fit-side">
              <KeyStats />
              <EftExportButton engine={engine} fit={fit} />
            </div>
            <details className="fit-stats">
              <summary>
                <span className="grp-caret" aria-hidden="true">▸</span>
                <span className="show">Show statistics</span>
                <span className="hide">Hide statistics</span>
              </summary>
              <ShipStatistics />
            </details>
          </div>
        </EveShipFitProvider>
      </TextsProvider>
    </ImagesProvider>
  )
}