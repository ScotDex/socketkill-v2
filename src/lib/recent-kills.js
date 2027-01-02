import { toFeedKill } from './kill-stream.js'

const SEARCH_URL = 'https://ws.socketkill.com/api/search?window=1h&page=1'
const NAMES_URL = 'https://esi.evetech.net/universe/names/'
const TIMEOUT_MS = 5000

async function fetchJson(url, options = {}) {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), ...options })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
}

async function loadNames(records) {
    const ids = [...new Set(
        records.flatMap(r => [r.finalBlowCorpID, r.victimAllianceID]).filter(Boolean)
    )]
    if (!ids.length) return new Map()
    try {
        const found = await fetchJson(NAMES_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(ids)
        })
        return new Map(found.map(({ id, name }) => [id, name]))
    } catch (err) {
        console.warn('[recent-kills] names failed:', err)
        return new Map()
    }
}

function fromRecord(record, source, names) {
    const kill = toFeedKill({
        killID: record.killID,
        value: { total: record.totalValue },
        system: {
            name: source.systems[record.systemID]?.name,
            region: source.regions[record.regionID]?.name,
            region_id: record.regionID,
            space: record.space
        },
        killmail: {
            killmail_time: record.time,
            solar_system_id: record.systemID,
            victim: {
                ship_type_id: record.shipID,
                ship_name: source.ships[record.shipID]?.name,
                character_name: record.victimName,
                corporation_id: record.victimCorpID,
                corporation_name: record.corpName,
                alliance_id: record.victimAllianceID,
                alliance_name: names.get(record.victimAllianceID),
                alliance_ticker: record.allianceTicker
            },
            attackers: [{
                final_blow: true,
                corporation_id: record.finalBlowCorpID,
                corporation_name: names.get(record.finalBlowCorpID),
                ship_name: source.ships[record.finalBlowShipID]?.name
            }]
        }
    })

    return {
        ...kill,
        attackerCount: record.attackerCount,
        weaponTypeIDs: !record.finalBlowIsNpc && record.finalBlowWeaponID ? [record.finalBlowWeaponID] : []
    }
}

export async function loadRecentKills(sourcePromise) {
    try {
        const [source, { kills }] = await Promise.all([sourcePromise, fetchJson(SEARCH_URL)])
        if (!source) return []
        const names = await loadNames(kills)
        return kills.map(record => fromRecord(record, source, names))
    } catch (err) {
        console.warn('[recent-kills] load failed:', err)
        return []
    }
}