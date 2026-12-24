<script>
  import { onMount, untrack } from 'svelte'
  import { flip } from 'svelte/animate'
  import { fade } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import { Tween, prefersReducedMotion } from 'svelte/motion'
  import { formatIsk } from '../../lib/helpers.js'
  import { externalLink } from '../../lib/entity-links.js'
  import { lootFilter, FITTED_GROUPS } from '../../lib/loot-filter.svelte.js'

  let { groups = [], droppedPct = 0, showSplit = false } = $props()

  const MODES = ['all', 'dropped', 'destroyed']
  const GREEN = 'var(--color-neon-green)'
  const RED = 'var(--color-isk-billion)'
  const GOLD = 'var(--color-whale-accent)'
  const MAX_ANIMATED_ROWS = 200

  // Match the server's unfiltered HTML first, then follow the shared filter.
  let mounted = $state(false)
  onMount(() => { mounted = true })
  const mode = $derived(mounted ? lootFilter.mode : 'all')

  let listHeight = $state(0)

  const count = (item, m) =>
    m === 'all' || m === 'fitted' ? (item.dropped || 0) + (item.destroyed || 0) : item[m] || 0

  const accent = (item) =>
    mode === 'dropped' ? GREEN
    : mode === 'destroyed' ? RED
    : item.dropped > 0 && item.destroyed > 0 ? GOLD
    : item.dropped > 0 ? GREEN
    : RED

  // Every group with its rows and total for the selected tab.
  // The row id uses its position because one item type can appear twice in a group.
  const view = $derived(
    groups.map((g) => {
      const items = mode === 'fitted' && !FITTED_GROUPS.includes(g.key) ? [] : g.items
      const rows = items
        .map((item, i) => ({ id: `${g.key}-${i}`, item, isk: (item.value || 0) * count(item, mode) }))
        .filter((r) => mode === 'all' || mode === 'fitted' || count(r.item, mode) > 0)
      return { key: g.key, label: g.label, rows, total: rows.reduce((s, r) => s + r.isk, 0) }
    })
  )
  const visible = $derived(view.filter((g) => g.rows.length > 0))

  const rowCount = $derived(groups.reduce((s, g) => s + g.items.length, 0))
  const ms = $derived(prefersReducedMotion.current || rowCount > MAX_ANIMATED_ROWS ? 0 : 260)

  // The server renders the real totals. $effect only runs in the browser,
  // so no animation is ever started on the server.
  const totalsByGroup = () => Object.fromEntries(view.map((g) => [g.key, g.total]))
  const totals = new Tween(untrack(totalsByGroup), { easing: cubicOut })
  $effect(() => {
    totals.set(totalsByGroup(), { duration: prefersReducedMotion.current ? 0 : 400 })
  })

  function iconFallback(e) {
    const img = e.currentTarget
    if (img.dataset.fb) return
    img.dataset.fb = '1'
    img.src = img.dataset.bp
  }
</script>

<div class="card loot-card" id="loot-card" style="--card-c: var(--color-neon-green); --d: 45ms">
  <header class="card-h flex justify-between items-center">
    <span>details</span>
    <div class="tabs" role="group" aria-label="Filter items">
      {#each MODES as m (m)}
        <button type="button" class={['tab', mode === m && 'is-active']} aria-pressed={mode === m} onclick={() => (lootFilter.mode = m)}>
          {m.toUpperCase()}
        </button>
      {/each}
    </div>
  </header>

  {#if showSplit}
    <div class="mx-4 mt-3">
      <div class="split-legend">
        <span class={['side', mode === 'destroyed' && 'quiet']} style:color={GREEN}>DROPPED {droppedPct}%</span>
        <span class={['side', mode === 'dropped' && 'quiet']} style:color={RED}>{(100 - droppedPct).toFixed(1)}% DESTROYED</span>
      </div>
      <div class="split-bar" title={`${droppedPct}% dropped`}>
        <span style:width={`${droppedPct}%`}></span>
      </div>
    </div>
  {/if}

  {#if groups.length === 0}
    <div class="ui p-4 text-sm text-[var(--color-text-faint)] italic">NO ITEMS</div>
  {:else}
    <div class="frame" style:height={listHeight ? `${listHeight}px` : undefined} style:transition-duration={`${ms}ms`}>
    <div id="manifest" class="p-4 space-y-5" bind:offsetHeight={listHeight}>
      {#each visible as g (g.key)}
        <div class="item-group">
          <div class="flex justify-between items-baseline border-b border-[color-mix(in_srgb,var(--color-neon-green)_18%,transparent)] pb-1 mb-2">
            <span class="grp">{g.label}</span>
            <span class="font-mono text-xs tabular-nums text-[var(--color-text-body)]">{formatIsk(totals.current[g.key])}</span>
          </div>
          <ul class="space-y-1 relative">
            {#each g.rows as { id, item, isk } (id)}
              <li
                class="flex items-center gap-2 text-sm hover:bg-white/[0.03] transition-colors pl-2 pr-1 -mx-1 border-l-2"
                style:--accent={accent(item)}
                data-row
                onpointerenter={(e) => e.pointerType === 'mouse' && (lootFilter.hover = { isk, side: item.dropped > 0 && mode !== 'destroyed' ? 'dropped' : 'destroyed' })}
                onpointerleave={() => (lootFilter.hover = null)}
                data-dropped={item.dropped > 0 ? '1' : undefined}
                data-destroyed={item.destroyed > 0 ? '1' : undefined}
                animate:flip={{ duration: ms, easing: cubicOut }}
                in:fade={{ duration: ms }}
                out:fade={{ duration: ms / 2 }}
              >
                <img
                  src={`https://images.evetech.net/types/${item.typeID}/${item.iconVariation ?? 'icon'}?size=32`}
                  data-bp={`https://images.evetech.net/types/${item.typeID}/bp?size=32`}
                  onerror={iconFallback}
                  class="w-6 h-6 flex-shrink-0" alt="" loading="lazy" />
                <div class="ui flex-1 min-w-0 truncate">
                  {#if item._nested}<span class="text-[var(--color-text-faint)] mr-1">—</span>{/if}
                  <a href={externalLink('type', item.typeID)} target="_blank" rel="noopener noreferrer" class="text-[var(--color-text-body)] link">{item.name}</a>
                </div>
                <div class="font-mono text-xs tabular-nums flex-shrink-0 w-24 text-right qty">
                  {#if item.dropped > 0 && mode !== 'destroyed'}<span style:color={GREEN}>+{item.dropped}</span>{/if}
                  {#if mode !== 'dropped' && mode !== 'destroyed' && item.dropped > 0 && item.destroyed > 0}<span class="mx-1 text-white/20">/</span>{/if}
                  {#if item.destroyed > 0 && mode !== 'dropped'}<span style:color={RED}>−{item.destroyed}</span>{/if}
                </div>
                <div class="font-mono text-xs tabular-nums text-[var(--color-text-faint)] w-20 text-right flex-shrink-0">
                  {mode === 'all' || mode === 'fitted' ? item.formattedValue : formatIsk(isk)}
                </div>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
      {#if visible.length === 0}
        <div class="ui text-sm text-[var(--color-text-faint)] italic">NO MATCHING ITEMS</div>
      {/if}
    </div>
    </div>
  {/if}
</div>

<style>
  .loot-card { scroll-margin-top: 1rem; }
  /* The card closes at the same pace as the rows, so none slide outside it */
  .frame { overflow: clip; transition: height cubic-bezier(0.215, 0.61, 0.355, 1); }
  .side { transition: opacity 0.25s; }
  .quiet { opacity: 0.35; }
</style>