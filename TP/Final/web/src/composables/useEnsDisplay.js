import { reactive } from "vue"
import { useEnsStore } from "../stores/ens"

const globalCache = reactive(new Map())

export function useEnsDisplay() {
  const ens = useEnsStore()

  async function ensNameFor(address) {
    if (!address) return null
    const key = address.toLowerCase()
    if (globalCache.has(key)) return globalCache.get(key)
    try {
      const name = await ens.reverseResolve(address)
      globalCache.set(key, name)
      return name
    } catch {
      globalCache.set(key, null)
      return null
    }
  }

  return { ensNameFor, cache: globalCache }
}
