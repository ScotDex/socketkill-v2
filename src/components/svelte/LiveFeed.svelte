<script>
    import { onMount } from 'svelte'
    import { fly, fade } from 'svelte/transition'
    import { flip } from 'svelte/animate'
    import { openKillStream } from '../../lib/kill-stream.js'
    import { loadRecentKills } from '../../lib/recent-kills.js'
    import KillRow from './KillRow.svelte'
    import ChipFacet from './ChipFacet.svelte'
    import QueryBuilder from './QueryBuilder.svelte'
    import BootSequence from './BootSequence.svelte'
    import WeaponKeywordFacet from './WeaponKeywordFacet.svelte'
    import { killCount, serverStatus, iskDestroyed, connectionStatus } from '../../lib/stats-store.js'
    import { filtersToParams, paramsToFilters } from '../../lib/filter-url.js'
    import {
        passesFilter,
        formatKillTime,
        MAX_FEED_SIZE,
        passesRadius,
        KILL_BUFFER_SIZE,
        MAX_CORPS,
        MAX_ALLIANCES,
        MAX_SYSTEMS,
        WHALE_THRESHOLD
    } from '../../lib/filter-logic.js'
    import {
        filterSource,
        itemsFuse,
        loadFilterSource,
        resolveWeaponKeyword
    } from '../../lib/filter-source-store.js'

    let killBuffer = $state([])
    let pausedKills = $state.raw(null)
    let earlierKills = $state.raw([])
    let liveWhenPaused = $state(0)
    let rewoundBy = $state(0)
    let corpCache = $state(new Set())
    let allianceCache = $state(new Set())
    

    let filters = $state({
        minValue: 0,
        regions: [],
        corps: [],
        alliances: [],
        systems: [],
        bands: [],
        weaponKeyword: '',
        radius: 0,
        origin: []
    })

let glitching = $state(false)
let glitchTimer = null



let filterCopied = $state(false)

async function copyFilterUrl() {
    try {
        await navigator.clipboard.writeText(window.location.href)
        filterCopied = true
        setTimeout(() => filterCopied = false, 1500)
    } catch (e) {
        console.warn('Clipboard write failed:', e)
    }
}

let urlSyncReady = $state(false)
$effect(() => {
    const qs = filtersToParams(filters).toString()
    if (!urlSyncReady) return
    const url = qs ? `?${qs}` : window.location.pathname
    history.replaceState(history.state, '', url)
    })

    const sdeRegionNames = $derived(
        $filterSource.loaded
            ? Object.values($filterSource.regions).map(r => r.name).sort()
            : []
    )
    const sdeSystemNames = $derived(
        $filterSource.loaded
            ? Object.values($filterSource.systems).map(s => s.name).sort()
            : []
    )
    const allianceSuggestions = $derived(Array.from(allianceCache))
    const corpSuggestions = $derived(Array.from(corpCache))
    const weaponMatchedIDs = $derived(resolveWeaponKeyword(filters.weaponKeyword, $itemsFuse))
    const radiusOrigin = $derived.by(() => {
        if (!filters.radius || !filters.origin.length || !$filterSource.loaded) return null
        const target = filters.origin[0].toLowerCase()
        for (const [id, sys] of Object.entries($filterSource.systems)) {
            if (sys.name?.toLowerCase() === target && typeof sys.x === 'number') {
                return { x: sys.x, y: sys.y, z: sys.z, systems: $filterSource.systems }
            }
        }
        return null
    })

    const matchesFilters = (kill) =>
        passesFilter(kill, filters, { weaponTypeIDs: weaponMatchedIDs }) &&
        passesRadius(kill, filters.radius, radiusOrigin)

    const allKills = $derived.by(() => {
        const live = new Set(killBuffer.map(k => k.id))
        return [...killBuffer, ...earlierKills.filter(k => !live.has(k.id))].slice(0, KILL_BUFFER_SIZE)
    })
    const rewindable = $derived(pausedKills ?? allKills)
    const shownKills = $derived.by(() => {
        if (!pausedKills) return killBuffer
        return rewoundBy ? pausedKills.slice(rewoundBy - 1) : pausedKills.slice(0, liveWhenPaused)
    })
    const filteredFeed = $derived(shownKills.filter(matchesFilters).slice(0, MAX_FEED_SIZE))
    const renderedKills = $derived(pausedKills ?? filteredFeed)
    const visibleIDs = $derived(new Set(filteredFeed.map(k => k.id)))
    const motion = $derived(pausedKills ? 0 : 1)

    const newerLabel = $derived.by(() => {
        if (!pausedKills) return ''
        const shownFrom = allKills.findIndex(k => k.id === shownKills[0].id)
        const newer = shownFrom === -1 ? allKills : allKills.slice(0, shownFrom)
        const count = newer.filter(matchesFilters).length
        const overflowed = shownFrom === -1 && allKills.length === KILL_BUFFER_SIZE
        return `${count}${overflowed ? '+' : ''} newer`
    })

    const historyLabel = $derived.by(() => {
        if (rewindable.length < 2) return ''
        const minutes = Math.round((rewindable[0].arrivedAt - rewindable.at(-1).arrivedAt) / 60_000)
        return minutes < 1 ? '<1 min' : `${minutes} min`
    })

    const shownAt = $derived(pausedKills ? formatKillTime(shownKills[0].arrivedAt) : '')

    function pause() {
        liveWhenPaused = killBuffer.length
        rewoundBy = 0
        pausedKills = allKills
    }

    function goLive() {
        pausedKills = null
        rewoundBy = 0
    }

    function rewindTo(position) {
        const steps = rewindable.length - position
        if (steps <= 0) return goLive()
        if (!pausedKills) pause()
        rewoundBy = steps
    }

    const hasActiveFilters = $derived(
        filters.minValue > 0 ||
        filters.regions.length > 0 ||
        filters.corps.length > 0 ||
        filters.alliances.length > 0 ||
        filters.systems.length > 0 ||
        filters.bands.length > 0 ||
        weaponMatchedIDs.size > 0 ||
        (filters.radius > 0 && filters.origin.length > 0)
    )

    function clearFilters() {
        filters.minValue = 0
        filters.regions = []
        filters.corps = []
        filters.alliances = []
        filters.systems = []
        filters.bands = []
        filters.weaponKeyword = ''
        filters.radius = 0
        filters.origin = []
    }

    const valuePresets = [
        { label: 'ANY', value: 0 },
        { label: '100M', value: 100_000_000 },
        { label: '1B', value: 1_000_000_000 },
        { label: '10B', value: 10_000_000_000 }
    ]

    const radiusPresets = [
    { label: 'OFF',    value: 0 },
    { label: '3.5 LY', value: 3.5 },
    { label: '5 LY',   value: 5 },
    { label: '7 LY',   value: 7 },
    { label: '10 LY',  value: 10 }
]

    const secBands = [
        { label: 'HS',   value: 'high',    color: 'var(--color-neon-green)' },
        { label: 'LS',   value: 'low',     color: 'var(--color-whale-accent)' },
        { label: 'NULL', value: 'null',    color: 'var(--color-isk-billion)' },
        { label: 'WH',   value: 'wh',      color: 'var(--color-terminal-blue)' },
        { label: 'POCH', value: 'pochven', color: 'var(--color-isk-billion)' }
    ]

    function toggleBand(value) {
        filters.bands = filters.bands.includes(value)
            ? filters.bands.filter(b => b !== value)
            : [...filters.bands, value]
    }

const BACKGROUND_COUNT = 238
const BACKGROUND_ROTATION_MS = 10 * 60 * 1000

function showBackground() {
    const number = String(Math.floor(Math.random() * BACKGROUND_COUNT) + 1).padStart(3, '0')
    const url = `https://edge.socketkill.com/backgrounds/bg-${number}.webp`
    const image = new Image()
    image.onload = () => {
        document.body.style.backgroundImage = `linear-gradient(rgba(13,17,23,0.8), rgba(13,17,23,0.8)), url('${url}')`
        document.body.style.backgroundSize = 'cover'
        document.body.style.backgroundAttachment = 'fixed'
        document.body.style.backgroundPosition = 'center'
    }
    image.src = url
}

    function rememberNames(kills) {
        for (const kill of kills) {
            if (kill.corpName) corpCache.add(kill.corpName)
            if (kill.finalBlowCorp) corpCache.add(kill.finalBlowCorp)
            if (kill.allianceName) allianceCache.add(kill.allianceName)
            if (kill.finalBlowAlliance) allianceCache.add(kill.finalBlowAlliance)
        }
        corpCache = new Set(corpCache)
        allianceCache = new Set(allianceCache)
    }

    onMount(() => {
        const sourceLoading = loadFilterSource()
        if (window.location.search) {
            filters = paramsToFilters(window.location.search)
        }
        urlSyncReady = true

        let pendingKills = []

        const flushInterval = setInterval(() => {
            if (pendingKills.length === 0) return
            const batch = pendingKills
            pendingKills = []

            if (!pausedKills && !glitching && batch.some(k => k.val >= WHALE_THRESHOLD)) {
                glitching = true
                glitchTimer = setTimeout(() => { glitching = false }, 400)
            }

            rememberNames(batch)
            killBuffer = [...batch.reverse(), ...killBuffer].slice(0, KILL_BUFFER_SIZE)
        }, 300)

        const closeStream = openKillStream({
            onKill: (kill) => {
                kill.timestamp = formatKillTime(kill.time)
                kill.arrivedAt = Date.now()
                pendingKills.push(kill)
            },
            onTotals: (totals) => {
                if (totals.totalScanned != null) killCount.set(totals.totalScanned)
                if (totals.totalIsk != null) iskDestroyed.set(totals.totalIsk)
            },
            onPlayers: ({ online, count, vip }) => {
                serverStatus.set({
                    count: count ?? 0,
                    version: online ? 'UNKNOWN' : 'OFFLINE',
                    vip,
                    active: online
                })
            },
            onStatus: (status) => connectionStatus.set(status)
        })

        loadRecentKills(sourceLoading).then((recent) => {
            for (const kill of recent) {
                kill.timestamp = formatKillTime(kill.time)
                kill.arrivedAt = Date.parse(kill.time)
            }
            rememberNames(recent)
            earlierKills = recent
        })

        showBackground()
        const backgroundInterval = setInterval(showBackground, BACKGROUND_ROTATION_MS)

        return () => {
            clearInterval(flushInterval)
            clearInterval(backgroundInterval)
            clearTimeout(glitchTimer)
            closeStream()
        }
    })
</script>

<div class="flex flex-col lg:flex-row gap-4" class:signal-interference={glitching}>
    <aside class="lf lg:w-[280px] lg:flex-shrink-0 lg:sticky lg:top-4 lg:self-start">

        <header class="flex items-center justify-between px-3 py-2.5 border-b border-[var(--color-border-dim)]">
            <span class="lbl lbl-title !text-[13px]">Live filter</span>
            <span class="ui text-xs tracking-[var(--track-label)] tabular-nums"
                class:text-[var(--color-neon-green)]={hasActiveFilters}
                class:text-[var(--color-text-faint)]={!hasActiveFilters}>
                {filteredFeed.length}/{shownKills.length}
            </span>
        </header>

        <div class="flex flex-col gap-6 p-3 pt-4">

            <section class="flex flex-col gap-1.5">
                <span class="lbl">value threshold <span class="lbl-unit">isk</span></span>
                <div class="flex gap-px bg-[var(--color-eve-border)] p-px">
                    {#each valuePresets as preset}
                        <button type="button" class="seg" class:on={filters.minValue === preset.value}
                            onclick={() => filters.minValue = preset.value}>
                            {preset.label}
                        </button>
                    {/each}
                </div>
            </section>

            <section class="flex flex-col gap-1.5">
                <span class="lbl">sec status</span>
                <div class="flex gap-px bg-[var(--color-eve-border)] p-px">
                    {#each secBands as band}
                        <button type="button" class="seg" class:on={filters.bands.includes(band.value)}
                            onclick={() => toggleBand(band.value)}>
                            {band.label}
                        </button>
                    {/each}
                </div>
            </section>

            <ChipFacet
                label="REGIONS"
                bind:items={filters.regions}
                suggestions={sdeRegionNames}
                placeholder="Add region"
            />

            <ChipFacet
                label="CORPORATIONS"
                bind:items={filters.corps}
                suggestions={corpSuggestions}
                placeholder="Add corporation"
                maxItems={MAX_CORPS}
                allowFreeText={true}
            />

            <ChipFacet
                label="SOLAR SYSTEMS"
                bind:items={filters.systems}
                suggestions={sdeSystemNames}
                placeholder="Add system"
                maxItems={MAX_SYSTEMS}
                allowFreeText={true}
            />

            <ChipFacet
                label="ALLIANCES"
                bind:items={filters.alliances}
                suggestions={allianceSuggestions}
                placeholder="Add alliance"
                maxItems={MAX_ALLIANCES}
                allowFreeText={true}
            />

            <ChipFacet
                label="ORIGIN SYSTEM"
                bind:items={filters.origin}
                suggestions={sdeSystemNames}
                placeholder="Set origin system"
                maxItems={1}
            />

            <section class="flex flex-col gap-1.5">
                <span class="lbl">proximity <span class="lbl-unit">ly</span></span>
                <div class="flex gap-px bg-[var(--color-eve-border)] p-px">
                    {#each radiusPresets as preset}
                        <button type="button" class="seg" class:on={filters.radius === preset.value}
                            onclick={() => filters.radius = preset.value}>
                            {preset.label}
                        </button>
                    {/each}
                </div>
            </section>

            <WeaponKeywordFacet bind:keyword={filters.weaponKeyword} />
        </div>

        {#if hasActiveFilters}
    <footer class="p-3 pt-0 flex flex-col gap-1.5" transition:fade={{ duration: 120 }}>
        <button type="button" class="flush share" onclick={copyFilterUrl}>
            {filterCopied ? 'LINK COPIED ✓' : 'SHARE FILTER ⧉'}
        </button>
        <button type="button" class="flush" onclick={clearFilters}>Flush filters ✕</button>
    </footer>
{/if}



    </aside>
    <div class="lg:flex-1 lg:self-start">
        <div class="sticky top-0 z-10 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-4 px-4 bg-[var(--color-dark-bg)] border-b border-[var(--color-eve-border)]">
            <span class="ui text-xs tracking-[var(--track-label)] tabular-nums text-[var(--color-text-body)] whitespace-nowrap">
                {pausedKills ? `Paused · ${shownAt}` : 'Kill feed'}
            </span>
            <label class="order-last lg:order-none w-full lg:w-auto lg:flex-1 flex items-center gap-3">
                <span class="ui text-xs tracking-[var(--track-label)] tabular-nums text-[var(--color-text-body)] whitespace-nowrap">
                    Rewind {historyLabel}
                </span>
                <input
                    type="range"
                    class="flex-1 min-w-0 h-11 cursor-pointer disabled:opacity-40 disabled:cursor-default"
                    style:accent-color={pausedKills ? 'var(--color-whale-accent)' : 'var(--color-neon-green)'}
                    min="0"
                    max={Math.max(1, rewindable.length)}
                    value={Math.max(1, rewindable.length) - rewoundBy}
                    aria-valuetext={pausedKills ? shownAt : 'Live'}
                    disabled={rewindable.length === 0}
                    oninput={(event) => rewindTo(event.currentTarget.valueAsNumber)}
                />
            </label>
            <button
                type="button"
                class="ui min-h-11 px-3 text-xs tracking-[var(--track-label)] tabular-nums whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-default"
                class:text-[var(--color-whale-accent)]={pausedKills}
                class:text-[var(--color-neon-green)]={!pausedKills}
                disabled={!pausedKills && killBuffer.length === 0}
                onclick={pausedKills ? goLive : pause}
            >
                {pausedKills ? `▶ Go live · ${newerLabel}` : '❚❚ Pause'}
            </button>
        </div>
        {#if filteredFeed.length === 0}
            <div class="flex items-center justify-center min-h-[400px]">
                <BootSequence />
            </div>
        {:else}
            <div class="kill-feed-panel">
                {#each renderedKills as kill (kill.zkillUrl)}
                    <div
                        hidden={!visibleIDs.has(kill.id)}
                        in:fly={{ x: -20, duration: 200 * motion }}
                        out:fade={{ duration: 80 * motion }}
                        animate:flip={{ duration: 150 * motion }}
                    >
                        <KillRow {kill} />
                    </div>
                {/each}
            </div>
        {/if}
    </div>

    <QueryBuilder />
</div>