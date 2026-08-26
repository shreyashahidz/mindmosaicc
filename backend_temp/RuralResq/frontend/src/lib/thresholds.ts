import type { Hospital } from '@/lib/types'

/** Single source of truth for "is this hospital in a warning state" so the
 * WS notification stream and the resource panels never disagree. */
export function hospitalIsFull(h: Hospital): boolean {
  return h.beds_available <= 0
}

export function lowStockMedicines(h: Hospital): string[] {
  return Object.entries(h.medicine_available)
    .filter(([, v]) => v <= 0)
    .map(([m]) => m)
}

export function bedsRatio(h: Hospital): number {
  return h.beds_total > 0 ? h.beds_available / h.beds_total : 0
}
