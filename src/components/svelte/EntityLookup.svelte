<script>
    import { fade } from 'svelte/transition'
    import { internalLink } from '../../lib/entity-links.js'

    const LOOKUP_URL = 'https://ws.socketkill.com/api/lookup'
    const ESI_IDS_URL = 'https://esi.evetech.net/latest/universe/ids/'
    const MIN_TERM_LENGTH = 3
    const TYPING_PAUSE_MS = 250

    // `suggestKey` is the group name in our API, `esiKey` the group name in ESI's.
    const GROUPS = [
        { kind: 'character', label: 'Pilots',       suggestKey: 'pilots',    esiKey: 'characters' },
        { kind: 'corp',      label: 'Corporations', suggestKey: 'corps',     esiKey: 'corporations' },
        { kind: 'alliance',  label: 'Alliances',    suggestKey: 'alliances', esiKey: 'alliances' },
        { kind: 'system',    label: 'Systems',      suggestKey: 'systems',   esiKey: 'systems' },
    ]

    let searchTerm = $state('')
    let lookupError = $state('')
    let lookupBusy = $state(false)
    let suggestions = $state(null)
    let isOpen = $state(false)
    let activeIndex = $state(-1)

    let typingTimer
    let pendingRequest

    // Each option carries its position in the whole list, so the arrow keys can cross groups.
    const groups = $derived.by(() => {
        let index = 0
        return GROUPS
            .map(({ kind, label, suggestKey }) => ({
                label,
                options: (suggestions?.[suggestKey] ?? []).map(hit => ({
                    ...hit,
                    href: linkFor(kind, hit.id),
                    index: index++,
                })),
            }))
            .filter(group => group.options.length > 0)
    })
    const options = $derived(groups.flatMap(group => group.options))
    const showPanel = $derived(isOpen && suggestions !== null)

    function linkFor(kind, id) {
        return kind === 'system' ? `/search?system=${id}` : internalLink(kind, id)
    }

    function cancelSuggestions() {
        clearTimeout(typingTimer)
        pendingRequest?.abort()
    }

    function handleInput() {
        cancelSuggestions()
        lookupError = ''
        activeIndex = -1

        const term = searchTerm.trim()
        if (term.length < MIN_TERM_LENGTH) {
            suggestions = null
            return
        }
        typingTimer = setTimeout(() => loadSuggestions(term), TYPING_PAUSE_MS)
    }

    async function loadSuggestions(term) {
        const request = new AbortController()
        pendingRequest = request
        try {
            const res = await fetch(`${LOOKUP_URL}?q=${encodeURIComponent(term.toLowerCase())}`, { signal: request.signal })
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            suggestions = await res.json()
            activeIndex = -1
            isOpen = true
        } catch (err) {
            if (request.signal.aborted) return
            // Suggestions are optional: Enter still works without them.
            console.warn('[LOOKUP] suggestions failed:', err.message)
            suggestions = null
        }
    }

    function handleKeydown(event) {
        if (event.key === 'Enter') {
            const active = options[activeIndex]
            if (showPanel && active) window.location.href = active.href
            else findExactName()
            return
        }
        if (event.key === 'Escape') {
            isOpen = false
            activeIndex = -1
            return
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        if (options.length === 0) return

        event.preventDefault()
        isOpen = true
        const step = event.key === 'ArrowDown' ? 1 : -1
        const start = activeIndex === -1 && step === -1 ? 0 : activeIndex
        activeIndex = (start + step + options.length) % options.length
    }

    function handleFocusOut(event) {
        if (!event.currentTarget.contains(event.relatedTarget)) isOpen = false
    }

    async function findExactName() {
        const term = searchTerm.trim()
        if (!term || lookupBusy) return
        cancelSuggestions()
        isOpen = false
        lookupBusy = true
        lookupError = ''
        try {
            const res = await fetch(ESI_IDS_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify([term]),
            })
            if (!res.ok) { lookupError = 'LOOKUP UNAVAILABLE'; return }
            const data = await res.json()
            for (const { kind, esiKey } of GROUPS) {
                const hit = data[esiKey]?.[0]
                if (hit) { window.location.href = linkFor(kind, hit.id); return }
            }
            lookupError = 'NO MATCH — EXACT NAME REQUIRED'
        } catch {
            lookupError = 'LOOKUP FAILED'
        } finally {
            lookupBusy = false
        }
    }

    $effect(() => cancelSuggestions)
</script>

<div class="relative w-[260px]" onfocusout={handleFocusOut}>
    <div class="lookup">
        <input type="text" class="lookup-input" placeholder="SEARCH NAMES OR SYSTEMS"
            role="combobox" autocomplete="off" spellcheck="false"
            aria-label="Search pilots, corporations, alliances and systems"
            aria-autocomplete="list"
            aria-expanded={showPanel}
            aria-controls="lookup-panel"
            aria-activedescendant={showPanel && activeIndex >= 0 ? `lookup-option-${activeIndex}` : undefined}
            bind:value={searchTerm}
            oninput={handleInput}
            onfocus={() => isOpen = true}
            onkeydown={handleKeydown} />
        <button type="button" class="lookup-go" onclick={findExactName}
            disabled={lookupBusy} aria-label="Find exact name">
            {lookupBusy ? '·' : '>'}
        </button>
    </div>

    {#if showPanel}
        <div id="lookup-panel" class="panel" role="listbox" aria-label="Suggestions">
            {#each groups as group (group.label)}
                <div role="group" aria-label={group.label}>
                    <div class="group-label" aria-hidden="true">{group.label}</div>
                    {#each group.options as option (option.id)}
                        <a id="lookup-option-{option.index}" href={option.href}
                            class={['option', { active: option.index === activeIndex }]}
                            role="option" tabindex="-1"
                            aria-selected={option.index === activeIndex}
                            onmousemove={() => activeIndex = option.index}>
                            <span class="name">{option.name}</span>
                            {#if option.ticker}<span class="ticker">[{option.ticker}]</span>{/if}
                        </a>
                    {/each}
                </div>
            {:else}
                <p class="empty">No suggestions. Press Enter to look up the exact name.</p>
            {/each}
        </div>
    {/if}

    {#if lookupError}
        <span class="lookup-err absolute top-full right-0 mt-1 whitespace-nowrap" role="alert"
            transition:fade={{ duration: 120 }}>{lookupError}</span>
    {/if}
</div>

<style>
    .panel {
        position: absolute;
        top: 100%;
        right: 0;
        z-index: 50;
        width: 320px;
        max-width: calc(100vw - 32px);
        max-height: 70vh;
        margin-top: 4px;
        padding-bottom: 8px;
        overflow-y: auto;
        background: var(--color-glass-bg);
        border: 1px solid var(--color-border-mid);
    }

    .group-label {
        padding: 8px 12px 4px;
        font-size: var(--fs-meta, 12px);
        letter-spacing: var(--track-label, 0.1em);
        text-transform: uppercase;
        color: var(--color-text-faint);
    }

    .option {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 12px;
        border-left: 2px solid transparent;
        font-size: var(--fs-secondary, 14px);
        color: var(--color-text-body);
        text-decoration: none;
    }

    .option.active {
        background: var(--color-feed-bg);
        border-left-color: var(--color-neon-green);
        color: white;
    }

    .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .ticker {
        flex-shrink: 0;
        color: var(--color-text-faint);
    }

    .empty {
        margin: 0;
        padding: 12px 12px 4px;
        font-size: var(--fs-secondary, 14px);
        color: var(--color-text-faint);
    }
</style>