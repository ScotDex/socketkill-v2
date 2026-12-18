export const MAX_FEED_SIZE = 100
export const KILL_BUFFER_SIZE = 200
export const WHALE_THRESHOLD = 10_000_000_000
export const BILLION_THRESHOLD = 1_000_000_000
export const MAX_CORPS = 5
export const MAX_ALLIANCES = 5
export const MAX_SYSTEMS = 5
export const SEC_BANDS = ['high', 'low', 'null', 'wh', 'pochven']

export function passesFilter(kill, filters, resolvedSets = {}) {
    if (filters.minValue > 0 && kill.val < filters.minValue) return false
    if (filters.regions.length && !filters.regions.includes(kill.region)) return false

    if (filters.corps.length) {
        const match = filters.corps.some(c =>
            (kill.corpName || '').toLowerCase().includes(c.toLowerCase()) ||
            (kill.finalBlowCorp || '').toLowerCase().includes(c.toLowerCase())
        )
        if (!match) return false
    }
    if (filters.alliances.length) {
        const match = filters.alliances.some(a =>
            (kill.allianceName || '').toLowerCase().includes(a.toLowerCase()) ||
            (kill.finalBlowAlliance || '').toLowerCase().includes(a.toLowerCase())
        )
        if (!match) return false
    }
    if (filters.systems.length) {
        const match = filters.systems.some(s =>
            (kill.system || '').toLowerCase() === s.toLowerCase()
        )
        if (!match) return false
    }
    if (filters.bands?.length) {
        if (!filters.bands.includes(kill.space)) return false
    }

    if (!passesWeaponKeyword(kill, resolvedSets.weaponTypeIDs)) return false

    return true
}

export function passesWeaponKeyword(kill, matchedTypeIDs) {
    if (!matchedTypeIDs || matchedTypeIDs.size === 0) return true  
    const ids = kill.weaponTypeIDs
    if (!Array.isArray(ids) || ids.length === 0) return false
    return ids.some((id) => matchedTypeIDs.has(id))
}
export function passesRadius(kill, radius, origin) {
    if (!radius || !origin) return true         
    if (typeof kill.systemId !== 'number') return false
    const sys = origin.systems?.[kill.systemId]
    if (!sys || typeof sys.x !== 'number') return false
    const dx = sys.x - origin.x
    const dy = sys.y - origin.y
    const dz = sys.z - origin.z
    return (dx * dx + dy * dy + dz * dz) <= radius * radius
}

export function formatIsk(value) {
    const num = Number(value) || 0
    if (num >= 1e12) return (num / 1e12).toFixed(2) + 'T'
    if (num >= 1e9) return (num / 1e9).toFixed(2) + 'B'
    if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M'
    if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K'
    return num.toLocaleString()
}

function formatUtcTime(date) {
    const hh = date.getUTCHours().toString().padStart(2, '0')
    const mm = date.getUTCMinutes().toString().padStart(2, '0')
    return `${hh}:${mm}`
}

export function getUtcTimestamp() {
    return formatUtcTime(new Date())
}

export function formatKillTime(iso) {
    if (!iso) return getUtcTimestamp()
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return getUtcTimestamp()
    return formatUtcTime(date)
}