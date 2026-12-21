<script>
    import { onMount, onDestroy } from 'svelte'

    export let shipTypeID
    export let posterUrl = null

    const MARGIN = 0.85
    const DWELL_MS = 8000
    const PITCH = 0.35

    const PATHS = {
        api: 'https://caldariprimeponyclub.com/eve/latest/',
        res: 'https://socketkill.com/res/',
        aud: 'https://caldariprimeponyclub.com/eve/latest/audio/'
    }

    let canvas
    let stage
    let tny = null
    let timer = null
    let drift = null

    const DRIFT_PER_MS = (2 * Math.PI) / 60000

    let status = 'idle'

    function loadLibrary() {
        if (window.__ccpwgl2Promise) return window.__ccpwgl2Promise

        window.__ccpwgl2Promise = new Promise((resolve, reject) => {
            if (window.CCPWGL2) return resolve(window.CCPWGL2)
            const el = document.createElement('script')
            el.src = '/ccpwgl2_int.min.js'
            el.onload = () => window.CCPWGL2
                ? resolve(window.CCPWGL2)
                : reject(new Error('bundle loaded but CCPWGL2 global is missing'))
            el.onerror = () => reject(new Error('failed to load ccpwgl2'))
            document.head.appendChild(el)
        })

        return window.__ccpwgl2Promise
    }

    async function render() {
        if (status !== 'idle') return

        status = 'loading'

        try {
            const mod = await loadLibrary()
            tny = mod.tny
            const tw2 = mod.tw2
            const sof = new mod.EveSOFDataHandler()
            tw2.Register({ dnaHandler: sof.handler })
            const rect = canvas.getBoundingClientRect()
            canvas.width = rect.width
            canvas.height = rect.height

            await tny.Initialize({
                canvas,
                camera: { canvas },

                scene: 'res:/dx9/scene/preview/generic.red',
                device: { effectProfile: 'effect.dx11' },
                paths: PATHS,
                resMan: { maxConcurrentLoads: 24 }
            })

            canvas.addEventListener('wheel', e => e.preventDefault(), { passive: false })

            const ship = await tny.GetScene().Fetch(shipTypeID)
            ship.SetRotationFromEulerDegreeValues(0, 90, 0).UpdateValues()
            const camera = tny.GetCamera()

            const aspect = canvas.width / canvas.height

            for (let i = 0; i < 40; i++) {
                if (camera.FitToScreen(ship, { margin: MARGIN, aspect })) break
                await new Promise(r => setTimeout(r, 100))
            }
            camera.wrapped.rotationY = PITCH
            status = 'ready'

            tny.GetScene().FetchNebula('res:/dx9/scene/universe/a01_cube.black')
                .catch(err => console.warn('[ShipViewer] nebula', err))


            let last = performance.now()
            const tick = now => {
                camera.wrapped.rotationX += Math.min(now - last, 50) * DRIFT_PER_MS
                last = now
                drift = requestAnimationFrame(tick)
            }
            drift = requestAnimationFrame(tick)

        } catch (err) {
            console.error('[ShipViewer]', err)
            status = 'failed'
        }
    }


    onMount(() => {
        const io = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && status === 'idle') {
                timer = setTimeout(render, DWELL_MS)
            } else {
                clearTimeout(timer)
                timer = null
            }
        }, { threshold: 0.5 })

        io.observe(stage)

        // Plain scrolling moves the page; only Ctrl + scroll reaches the camera and zooms.
        const keepPageScroll = e => { if (!e.ctrlKey) e.stopPropagation() }
        stage.addEventListener('wheel', keepPageScroll, { capture: true, passive: true })

        return () => {
            stage.removeEventListener('wheel', keepPageScroll, { capture: true })
            io.disconnect()
            clearTimeout(timer)
        }
    })

        onDestroy(() => {
        if (drift) cancelAnimationFrame(drift)
        try { tny?.GetScene?.()?.ClearObjects?.() } catch {}
    })
</script>

<div class="stage" bind:this={stage}>
    {#if posterUrl}
        <img class="poster" class:gone={status === 'ready'} src={posterUrl} alt="" />
    {/if}

    <canvas bind:this={canvas} class:visible={status === 'ready'}></canvas>

    {#if status === 'failed'}
        <span class="msg">3D view unavailable</span>
    {:else if status === 'ready'}
        <span class="hint" title="Ctrl + scroll to zoom">Drag to rotate</span>
    {/if}
</div>

<style>
    .stage {
        position: relative;
        isolation: isolate;
        width: 100%;
        height: 100%;
    }

    .poster, canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        mask-image: radial-gradient(closest-side, #000 75%, transparent 100%);
        -webkit-mask-image: radial-gradient(closest-side, #000 75%, transparent 100%);
    }

    .poster {
        object-fit: cover;
        z-index: 1;
        opacity: 1;
        transition: opacity 0.8s ease-out;
    }

    .poster.gone {
        opacity: 0;
        pointer-events: none;
    }

    canvas {
        opacity: 0;
        transition: opacity 0.8s ease-out;
    }

    canvas.visible {
        opacity: 1;
    }

    .msg,
    .hint {
        position: absolute;
        inset: auto 0 8%;
        z-index: 2;
        text-align: center;
        font-size: var(--fs-meta);
        color: var(--color-text-faint);
        pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
        .poster, canvas { transition: none; }
    }
</style>