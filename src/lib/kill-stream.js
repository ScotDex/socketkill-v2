const STREAM_URL = 'https://ws.socketkill.com/stream'
const IMAGES = 'https://images.evetech.net'
const RETRY_MS = 5000
const UNKNOWN = 'Unknown'

function finalBlowName(attackers) {
    const attacker = attackers.find(a => a.final_blow)
    if (attacker?.corporation_id) return attacker.corporation_name ?? UNKNOWN
    return attacker?.ship_name ?? UNKNOWN
}

function playerWeapons(attackers) {
    return [...new Set(
        attackers
            .filter(a => a.character_id != null && a.weapon_type_id != null)
            .map(a => a.weapon_type_id)
    )]
}

export function toFeedKill({ killID, killmail, system, value }) {
    const { victim, attackers } = killmail
    const ship = victim.ship_name ?? UNKNOWN
    const corpName = victim.corporation_name ?? UNKNOWN
    const systemName = system?.name ?? 'Unknown System'
    const region = system?.region ?? (system?.region_id ? UNKNOWN : 'K-Space')
    const space = system?.space === 'abyssal' ? 'null' : system?.space ?? 'unknown'
    const finalBlowCorp = finalBlowName(attackers)

    return {
        id: killID,
        time: killmail.killmail_time,
        val: value.total,
        ship,
        shipId: victim.ship_type_id,
        article: /^[aeiou]/i.test(ship) ? 'an' : 'a',
        system: systemName,
        systemId: killmail.solar_system_id,
        region,
        space,
        isTriglavian: space === 'pochven',
        locationLabel: `System: ${systemName} | Region: ${region} | Final Blow: ${finalBlowCorp}`,
        victimName: victim.character_name ?? corpName,
        characterId: victim.character_id ?? null,
        corpName,
        corporationId: victim.corporation_id ?? null,
        allianceName: victim.alliance_name ?? null,
        allianceTicker: victim.alliance_ticker ?? null,
        allianceId: victim.alliance_id ?? null,
        finalBlowCorp,
        attackerCount: attackers.length,
        weaponTypeIDs: playerWeapons(attackers),
        zkillUrl: `https://socketkill.com/kill/${killID}`,
        shipImageUrl: `${IMAGES}/types/${victim.ship_type_id}/render?size=128`,
        corpImageUrl: `${IMAGES}/corporations/${victim.corporation_id}/logo?size=128`,
        allianceImageUrl: `${IMAGES}/alliances/${victim.alliance_id || 1}/logo?size=128`
    }
}

export function openKillStream({ onKill, onTotals, onPlayers, onStatus }) {
    let source
    let retryTimer

    function open() {
        source = new EventSource(STREAM_URL)
        source.onopen = () => onStatus('online')
        source.onerror = () => {
            onStatus('offline')
            if (source.readyState === EventSource.CLOSED) {
                retryTimer = setTimeout(open, RETRY_MS)
            }
        }
        source.addEventListener('kill', e => onKill(toFeedKill(JSON.parse(e.data))))
        source.addEventListener('totals', e => onTotals(JSON.parse(e.data)))
        source.addEventListener('players', e => onPlayers(JSON.parse(e.data)))
    }

    open()

    return () => {
        clearTimeout(retryTimer)
        source.close()
    }
}