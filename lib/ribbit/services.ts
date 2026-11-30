/**
 * The chat's services in the browser: the same routes the tool pages call (/api/tax, /api/zori), and Ribbit for
 * typed questions (/api/ribbit-ask). Every failure comes back null, which the engine answers honestly ("I don't
 * have rental prices for…", "My answers are down for a moment") rather than with a guess. Rent arm D's net worth comes
 * from the app backend (/api/ribbit-preview).
 */
import type { AskResult, ChatServices } from './engine'
import { moneyAskData, offerPlanData, rentPlanData, startupPlanData } from './payload'

async function json<T>(res: Response): Promise<T | null> {
  return res.ok ? ((await res.json().catch(() => null)) as T | null) : null
}

export const browserServices: ChatServices = {
  async tax(salaryAnnual, state, pretaxAnnual) {
    try {
      const res = await fetch('/api/tax', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ salaryAnnual, state, ...(pretaxAnnual ? { pretaxAnnual } : {}) }) })
      return await json(res)
    } catch {
      return null
    }
  },
  async metros(state) {
    try {
      const d = await json<{ options?: { label: string; value: string }[] }>(await fetch(`/api/zori?state=${encodeURIComponent(state)}`))
      return Array.isArray(d?.options) ? d!.options! : []
    } catch {
      return []
    }
  },
  async medianRent(stateName, regionName) {
    try {
      const d = await json<{ medianRent?: number }>(await fetch(`/api/zori?state=${encodeURIComponent(stateName)}&region=${encodeURIComponent(regionName)}`))
      return typeof d?.medianRent === 'number' && d.medianRent > 0 ? d.medianRent : null
    } catch {
      return null
    }
  },
  async findMetros(city, stateCode) {
    try {
      const q = `find=${encodeURIComponent(city)}${stateCode ? `&st=${stateCode}` : ''}`
      const d = await json<{ matches?: { label: string; value: string; stateCode: string }[] }>(await fetch(`/api/zori?${q}`))
      return Array.isArray(d?.matches) ? d!.matches! : []
    } catch {
      return []
    }
  },
  async preview(input) {
    try {
      const d = await json<{ values?: number[] }>(await fetch('/api/ribbit-preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }))
      return Array.isArray(d?.values) ? d!.values! : null
    } catch {
      return null
    }
  },
  async ask({ flow: chatFlow, facts, message, step, history, thread }) {
    // The backend's reader knows rent, offer and money: a startup offer is asked as an offer, with its pay and its
    // equity figures (startupPlanData), and a first paycheck as an offer, with its pay, place and match.
    const flow = chatFlow === 'startup' || chatFlow === 'paycheck' ? 'offer' : chatFlow
    try {
      const planData = chatFlow === 'startup' ? startupPlanData(facts) : flow === 'offer' ? offerPlanData(facts) : flow === 'money' ? null : rentPlanData(facts)
      const money = flow === 'money' ? moneyAskData(facts) : undefined
      const res = await fetch('/api/ribbit-ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flow, planData, money, message, step, thread,
          history: history.map((h) => ({ role: h.from === 'in' ? 'user' : 'assistant', text: h.text })),
        }),
      })
      // A rate-limited caller still gets the route's own reply text.
      return (await res.json().catch(() => null)) as AskResult | null
    } catch {
      return null
    }
  },
}
