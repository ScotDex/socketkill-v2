<script>
    import { formatIsk, WHALE_THRESHOLD, BILLION_THRESHOLD } from '../../lib/filter-logic.js'
    const LANDING_MS = 1000
    let { kill } = $props()
    let landing = $state(Date.now() - kill.arrivedAt < LANDING_MS)
    const isWhale = $derived(kill.val >= WHALE_THRESHOLD)
    const isBillion = $derived(kill.val >= BILLION_THRESHOLD)
    function getVictimDisplay(k) {
        return k.victimName === k.corpName ? k.victimName : `${k.victimName} of ${k.corpName}`
    }
</script>


<a
    href={kill.zkillUrl}
    target="_blank"
    rel="noopener noreferrer"
    class="kill-row group relative overflow-hidden flex items-center justify-between border-b border-[var(--color-eve-border)] border-l-2 border-l-transparent py-2 px-4 min-h-[64px] {isWhale ? 'whale-row' : ''}"
    class:landing
>
    <div class="flex items-center flex-1">
        <div class="kill-main flex items-center">
            <div class="w-16 h-16 bg-black border border-[var(--color-border-dim)] overflow-hidden mr-4">
                <img src={kill.shipImageUrl} alt="" class="w-full h-full object-cover" loading="lazy" />
            </div>
            <div class="ml-2">
                <span class="ship-name text-white text-base block">
                    <span class="text-[var(--color-text-faint)] text-sm font-mono mr-1.5">{kill.timestamp}</span>
                    <strong class="font-semibold">{getVictimDisplay(kill)}</strong>
                    lost {kill.article}
                    <strong class="font-semibold inline-block">{kill.ship}</strong>
                </span>
                <div>
                    <span class="kill-loc text-[var(--color-terminal-blue)] text-sm"
                        class:triglavian={kill.isTriglavian}
                        title={kill.isTriglavian ? kill.locationLabel : undefined}>
                        {kill.locationLabel}
                    </span>
                </div>
                        </div>
        </div>
        <span class="kill-go" aria-hidden="true">VIEW KILL ↗</span>
    </div>
    <div class="flex items-center">
        <div class="w-12 h-12 bg-[var(--color-dark-bg)] border border-[var(--color-eve-border)] flex items-center justify-center mr-3">
            <img src={kill.corpImageUrl} alt={kill.corpName} class="w-[44px] h-[44px]" loading="lazy" />
        </div>
        <div class="w-12 h-12 bg-[var(--color-dark-bg)] border border-[var(--color-eve-border)] flex items-center justify-center mr-3">
            <img src={kill.allianceImageUrl} alt={kill.allianceName ?? ''} class="w-[44px] h-[44px]" loading="lazy" />
        </div>
        <div class="w-[120px] text-right pr-2">
            <div class="kill-isk font-bold font-mono {isBillion ? 'text-[var(--color-whale-accent)] text-xl' : 'text-[var(--color-neon-green)] text-lg'}"
                onanimationend={() => landing = false}>
                {formatIsk(kill.val)}
            </div>
            <div class="kill-attackers text-[var(--color-text-faint)] font-mono text-xs mt-0.5">
                {kill.attackerCount} {kill.attackerCount === 1 ? 'attacker' : 'attackers'}
            </div>
        </div>
    </div>
</a>