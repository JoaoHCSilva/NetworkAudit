import { ref } from 'vue'

const STORAGE_KEY = 'auditnetwork:theme'

function getInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // ignore
  }
  return 'dark'
}

const theme = ref<'dark' | 'light'>(getInitialTheme())

function applyTheme(value: 'dark' | 'light') {
  const root = document.documentElement
  if (value === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
}

// Apply immediately on module load
if (typeof document !== 'undefined') {
  applyTheme(theme.value)
}

export function useTheme() {
  function setTheme(value: 'dark' | 'light') {
    theme.value = value
    applyTheme(value)
    try {
      localStorage.setItem(STORAGE_KEY, value)
    } catch {
      // ignore
    }
  }

  function toggleTheme() {
    setTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  return {
    theme,
    setTheme,
    toggleTheme,
  }
}
