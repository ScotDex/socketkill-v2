<script>
    import { onMount } from 'svelte'
    import { connectionStatus, serverStatus } from '../../lib/stats-store.js'

    let { text = 'SOCKET.KILL', lostText = 'SIGNAL LOST', speed = 80 } = $props()

    const DROP_GRACE_MS = 5_000       // ignore brief drops
    const CONNECT_GRACE_MS = 15_000   // never connected at all
    const SLIP_MS = 160               // how long a wrong character shows
    const SLIP_GAP = { steady: [45_000, 90_000], weak: [4_000, 9_000] }
    const SLIPS = { S: '5', O: '0', C: '(', K: 'X', E: '3', T: '7', '.': ':', I: '1', L: '1' }

    let cells = $state([])            // { ch, tone, typed }
    let cursorAt = $state(-1)         // cell the cursor is typing over, or -1
    let slip = $state(-1)             // cell showing a wrong character, or -1
    let cursorVisible = $state(true)
    let ready = $state(false)         // the intro has finished
    let still = $state(false)         // the visitor prefers reduced motion

    let linkDown = $state(false)
    let downtime = $state(false)
    const tone = $derived(linkDown ? 'lost' : downtime ? 'downtime' : 'live')

    const shown = (cell, i) => {
        if (i === cursorAt) return '_'
        const ch = i === slip ? (SLIPS[cell.ch] ?? '#') : cell.ch
        return ch === ' ' ? '\u00a0' : ch
    }

    onMount(() => {
        still = matchMedia('(prefers-reduced-motion: reduce)').matches

        if (still) {
            cells = [...text].map((ch) => ({ ch, tone: 'live', typed: 0 }))
            ready = true
        }

        const intro = still ? null : setInterval(() => {
            if (cells.length < text.length) {
                cells.push({ ch: text[cells.length], tone: 'live', typed: 0 })
            } else {
                clearInterval(intro)
                ready = true
            }
        }, speed)

        const blink = still ? null : setInterval(() => { cursorVisible = !cursorVisible }, 500)

        // The store starts as "offline" before any data arrives, so skip that first value.
        let updates = 0
        const unsubscribe = serverStatus.subscribe((s) => {
            updates++
            if (updates > 1 || s.active) downtime = s.active === false
        })

        return () => {
            clearInterval(intro)
            clearInterval(blink)
            unsubscribe()
        }
    })


    $effect(() => {
        if ($connectionStatus === 'online') { linkDown = false; return }
        const wait = $connectionStatus === 'offline' ? DROP_GRACE_MS : CONNECT_GRACE_MS
        const timer = setTimeout(() => { linkDown = true }, wait)
        return () => clearTimeout(timer)
    })


    $effect(() => {
        if (!ready) return
        const nextTone = tone
        const target = nextTone === 'live' ? text : lostText

        if (still) {
            cells = [...target].map((ch) => ({ ch, tone: nextTone, typed: 1 }))
            return
        }

        let i = 0
        const timer = setInterval(() => {
            const cell = i < target.length ? cells[i] : null
            if (!cell) {
                cursorAt = -1
                clearInterval(timer)
                return
            }
            if (cell.ch !== target[i] || cell.tone !== nextTone) {
                cells[i] = { ch: target[i], tone: nextTone, typed: cell.typed + 1 }
                cursorAt = i + 1 < target.length ? i + 1 : -1
            }
            i++
        }, speed)

        return () => {
            clearInterval(timer)
            cursorAt = -1
        }
    })

    $effect(() => {
        if (!ready || still || tone !== 'live') return
        const [min, max] = $connectionStatus === 'online' ? SLIP_GAP.steady : SLIP_GAP.weak
        let timer
        const queue = () => {
            timer = setTimeout(() => {
                slip = Math.floor(Math.random() * text.length)
                timer = setTimeout(() => { slip = -1; queue() }, SLIP_MS)
            }, min + Math.random() * (max - min))
        }
        queue()
        return () => { clearTimeout(timer); slip = -1 }
    })
</script>

<span class="title font-mono tracking-widest text-3xl font-bold" role="img"
    aria-label={tone === 'live' ? text : `${text}: ${lostText}`}>
    {#each cells as cell, i}{#key cell.typed}<span
        class={cell.typed ? 'retyped' : 'char-land'} data-tone={cell.tone}>{shown(cell, i)}</span>{/key}{/each}<span
        class="cursor-end" data-tone={tone} class:invisible={!cursorVisible || cursorAt !== -1}>_</span>
</span>

<style>
    .title { white-space: nowrap; }

    [data-tone='live']     { --tone: var(--color-neon-green); }
    [data-tone='downtime'] { --tone: var(--color-whale-accent); }
    [data-tone='lost']     { --tone: var(--color-isk-billion); }

    .cursor-end { color: var(--tone); }

    .retyped {
        display: inline-block;
        color: var(--tone);
        text-shadow: 0 0 8px color-mix(in srgb, var(--tone) 60%, transparent);
        animation: retype 0.4s ease-out;
    }

    @keyframes retype {
        from { color: #fff; }
    }

    @media (prefers-reduced-motion: reduce) {
        .retyped { animation: none; }
    }
</style>
