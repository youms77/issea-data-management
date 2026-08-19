import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api from '../lib/api.js'

const DataContext = createContext(null)

const STORAGE_KEY = 'issea-data-session'

export function DataProvider({ children }) {
  const [state, setState] = useState(() => {
    // Restore session id from storage — not the data itself, just the handle
    if (typeof window === 'undefined') return emptyState()
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        return { ...emptyState(), sessionId: parsed.sessionId || null }
      }
    } catch {}
    return emptyState()
  })

  // Persist sessionId only — lightweight handle
  useEffect(() => {
    if (state.sessionId) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sessionId: state.sessionId }))
    }
  }, [state.sessionId])

  // If we have a sessionId from storage but no loaded data, try rehydrating
  useEffect(() => {
    let cancelled = false
    async function rehydrate() {
      if (!state.sessionId || state.loaded) return
      try {
        const s = await api.summary(state.sessionId)
        if (cancelled) return
        setState((prev) => ({
          ...prev,
          loaded: true,
          summary: s.summary,
          variableTypes: s.variable_types,
          preview: s.preview,
          columns: s.preview.columns,
          transformLog: s.transform_log || null,
        }))
      } catch {
        // Session expired — clear
        localStorage.removeItem(STORAGE_KEY)
        setState(emptyState())
      }
    }
    rehydrate()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.sessionId])

  const ingest = useCallback((data, filename) => {
    setState({
      sessionId: data.session_id,
      filename: filename || data.filename || 'dataset',
      summary: data.summary,
      variableTypes: data.variable_types,
      preview: data.preview,
      columns: data.preview.columns,
      transformLog: { scaling: {}, encoding: {}, history: [] },
      loaded: true,
    })
  }, [])

  const refresh = useCallback(async () => {
    if (!state.sessionId) return
    const s = await api.summary(state.sessionId)
    setState((prev) => ({
      ...prev,
      loaded: true,
      summary: s.summary,
      variableTypes: s.variable_types,
      preview: s.preview,
      columns: s.preview.columns,
      transformLog: s.transform_log || prev.transformLog,
    }))
  }, [state.sessionId])

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setState(emptyState())
  }, [])

  return (
    <DataContext.Provider value={{ ...state, ingest, refresh, reset }}>
      {children}
    </DataContext.Provider>
  )
}

function emptyState() {
  return {
    sessionId: null,
    filename: null,
    summary: null,
    variableTypes: null,
    preview: null,
    columns: [],
    transformLog: null,
    loaded: false,
  }
}

export const useData = () => useContext(DataContext)
