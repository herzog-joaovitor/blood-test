export const SIZES = [250_000, 1_000_000, 3_000_000]

/** The largest file the device should open twice at once without trouble. */
export function startingSize(): number {
  if (matchMedia('(pointer: coarse)').matches) return SIZES[0]!
  // Only some browsers tell, and none reports more than 8 GB or so.
  const { deviceMemory = 4 } = navigator as Navigator & { deviceMemory?: number }
  return deviceMemory >= 8 ? SIZES[2]! : SIZES[1]!
}
