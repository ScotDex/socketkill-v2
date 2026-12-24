<script>
  import { onMount, untrack } from 'svelte'
  import { cubicOut } from 'svelte/easing'
  import { Tween, prefersReducedMotion } from 'svelte/motion'
  import { parseIsk, formatIsk } from '../../lib/helpers.js'
  import { lootFilter } from '../../lib/loot-filter.svelte.js'

  let { total, dropped, destroyed, fitted, damageTaken, totalColor = '#fff', systemID, regionID } = $props()

  const GREEN = 'var(--color-neon-green)'
  const RED = 'var(--color-isk-billion)'

  // Match the server's HTML first, then follow the shared filter.
  let mounted = $state(false)
  const mode = $derived(mounted ? lootFilter.mode : 'all')

  const views = $derived({
    all: { label: 'TOTAL VALUE', text: total, color: totalColor },
    dropped: { label: 'DROPPED', text: dropped, color: GREEN },
    destroyed: { label: 'DESTROYED', text: destroyed, color: RED },
    fitted: { label: 'FITTING', text: fitted, color: '#fff' },
  })
  const view = $derived(views[mode])

  // The headline rolls between figures, then settles on the exact text.
  const headline = new Tween(untrack(() => parseIsk(total)), { easing: cubicOut })
  let rolling = $state(false)
  $effect(() => {
    const target = parseIsk(view.text)
    if (target === untrack(() => headline.target)) return
    rolling = true
    headline.set(target, { duration: prefersReducedMotion.current ? 0 : 400 }).then(() => {
      if (headline.target === target) rolling = false
    })
  })

  const pct = (value) => {
    const all = parseIsk(dropped) + parseIsk(destroyed)
    return all > 0 ? Math.min(100, (value / all) * 100) : 0
  }
  const droppedPct = $derived(pct(parseIsk(dropped)))
  const edge = $derived(mode === 'fitted' ? pct(parseIsk(fitted)) : droppedPct)

  // Hovering a loot row marks its share of the kill on the bar.
  const mark = $derived.by(() => {
    if (!mounted || !lootFilter.hover) return null
    const width = Math.max(1, pct(lootFilter.hover.isk))
    const left = lootFilter.hover.side === 'dropped' ? 0 : droppedPct
    return { left: Math.min(left, 100 - width), width }
  })

  function pick(next) {
    lootFilter.mode = lootFilter.mode === next ? 'all' : next
    if (lootFilter.mode !== 'all') revealLoot()
  }

  // On a phone the loot card sits below the fold, so bring it into view.
  function revealLoot() {
    const card = document.getElementById('loot-card')
    if (!card) return
    const { top, bottom } = card.getBoundingClientRect()
    if (top < window.innerHeight * 0.75 && bottom > 120) return
    card.scrollIntoView({ behavior: prefersReducedMotion.current ? 'auto' : 'smooth', block: 'start' })
  }

  let activity = $state({ system: null, region: null })
  async function loadActivity(kind, id) {
    if (!id) return
    try {
      const res = await fetch(`https://ws.socketkill.com/api/search?${kind}=${id}&window=1h`)
      if (res.ok) activity[kind] = (await res.json()).total
    } catch {}
  }

  onMount(() => {
    mounted = true
    loadActivity('system', systemID)
    loadActivity('region', regionID)
  })
</script>

{#snippet pickCell(key, label, value, color)}
  <button type="button" class={['pick', mode === key && 'on', mode !== 'all' && mode !== key && 'quiet']}
    style:--pick={color} aria-pressed={mode === key} onclick={() => pick(key)}>
    <span class="k">{label}</span>
    <span class="v" style:color={color}>{value ?? '—'}</span>
  </button>
{/snippet}

{#snippet activityCell(label, count)}
  <div class={count != null && 'ready'}>
    <div class="k">{label}</div>
    {#if count == null}<div class="v">—</div>{:else}<div class="v" data-count>{count} KILLS/HR</div>{/if}
  </div>
{/snippet}

<div class="value-head">
  <div class="k">{view.label}</div>
  <div class="total" style:color={view.color}>{rolling ? formatIsk(headline.current) : (view.text ?? '—')}</div>
  {#if droppedPct > 0 || pct(parseIsk(destroyed)) > 0}
    <div class="value-bar" aria-hidden="true">
      <span class="value-part" style:width={`${edge}%`} style:background={mode === 'fitted' ? '#fff' : GREEN} style:opacity={mode === 'destroyed' ? 0.2 : 1}></span>
      <span class="value-part" style:width={`${100 - edge}%`} style:background={RED} style:opacity={mode === 'destroyed' ? 1 : mode === 'all' ? 0.35 : 0.15}></span>
      {#if mark}<span class="mark" style:left={`${mark.left}%`} style:width={`${mark.width}%`}></span>{/if}
    </div>
  {/if}
  <div class="stat-grid">
    {@render pickCell('dropped', 'DROPPED', dropped, GREEN)}
    {@render pickCell('destroyed', 'DESTROYED', destroyed, RED)}
  </div>
</div>
<div class="stat-grid stat-rest">
  {@render pickCell('fitted', 'FITTING', fitted, '#fff')}
  <div><div class="k">DAMAGE TAKEN</div><div class="v">{damageTaken?.toLocaleString('en-GB') ?? '—'}</div></div>
  {@render activityCell('SYSTEM ACTIVITY', activity.system)}
  {@render activityCell('REGION ACTIVITY', activity.region)}
</div>

<style>
  .total { transition: color 0.26s; }
  .value-bar { position: relative; display: flex; height: 6px; margin-top: 0.6rem; overflow: hidden; background: var(--color-feed-bg); }
  .value-part { transition: width 0.4s cubic-bezier(0.215, 0.61, 0.355, 1), opacity 0.26s, background-color 0.26s; }
  .mark { position: absolute; top: 0; bottom: 0; background: #fff; transition: left 0.15s, width 0.15s; }

  .pick {
    position: relative; display: block; margin: -0.35rem -0.5rem; padding: 0.35rem 0.5rem;
    text-align: left; cursor: pointer; transition: background-color 0.2s, opacity 0.26s;
  }
  .pick:nth-child(even) { text-align: right; }
  .pick .k, .pick .v { display: block; }
  .pick .k { text-decoration: underline dotted rgb(255 255 255 / 0.35); text-underline-offset: 4px; }
  .pick:hover { background: color-mix(in srgb, var(--pick) 8%, transparent); }
  .pick.on { background: color-mix(in srgb, var(--pick) 13%, transparent); box-shadow: inset 0 -2px 0 var(--pick); }
  .pick.quiet .v { opacity: 0.6; }
  .pick:focus-visible { outline: 2px solid var(--pick); outline-offset: -1px; }

  @media (prefers-reduced-motion: reduce) { .total, .value-part, .mark, .pick { transition: none; } }
</style>