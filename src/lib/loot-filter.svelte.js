
export const lootFilter = $state({ mode: 'all', hover: null })

if (typeof document !== 'undefined') {
  document.addEventListener('astro:before-swap', () => {
    lootFilter.mode = 'all'
    lootFilter.hover = null
  })
}

export const FITTED_GROUPS = ['high', 'mid', 'low', 'rig', 'subsystem', 'drone', 'fighter']