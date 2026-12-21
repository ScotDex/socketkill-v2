function initKillPage() {
  const tabs = document.getElementById('loot-tabs')
  const manifest = document.getElementById('manifest')
  if (tabs && manifest) {
    const groups = [...manifest.querySelectorAll('[data-group]')]
    const empty = document.getElementById('manifest-empty')

    const apply = (mode) => {
      let anyVisible = false
      for (const g of groups) {
        let groupHas = false
        for (const li of g.querySelectorAll('[data-row]')) {
          const isDropped = li.dataset.dropped === '1'
          const isDestroyed = li.dataset.destroyed === '1'
          const show = mode === 'all'
            || (mode === 'dropped' && isDropped)
            || (mode === 'destroyed' && isDestroyed)
          li.hidden = !show
          if (show) groupHas = true
        }
        g.hidden = !groupHas
        if (groupHas) anyVisible = true
      }
      if (empty) empty.hidden = anyVisible
    }

    tabs.addEventListener('click', (e) => {
      const active = e.target.closest('button')
      if (!active) return
      for (const t of tabs.querySelectorAll('button')) {
        t.setAttribute('aria-pressed', String(t === active))
      }
      apply(active.dataset.mode)
    })
  }

  async function loadActivity(rowId, param) {
    const row = document.getElementById(rowId)
    const id = row?.dataset.id
    if (!id) return
    try {
      const res = await fetch(`https://ws.socketkill.com/api/search?${param}=${id}&window=1h`)
      if (!res.ok) return
      const data = await res.json()
      row.querySelector('[data-count]').textContent = `${data.total} kills/hr`
      row.hidden = false
    } catch (err) {
      console.warn('[KillPage] activity lookup failed', err)
    }
  }
  loadActivity('sys-activity', 'system')
  loadActivity('reg-activity', 'region')
}
document.addEventListener('astro:page-load', initKillPage)