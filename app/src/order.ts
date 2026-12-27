// One Fisher–Yates permutation per queue. Preview, backwards and forwards
// share this cycle, including the transition between its last and first track.
export function shuffledOrder(length: number): number[] {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function queueStep(n: number, order: number[], current: number, delta = 1) {
  if (n < 2) return null;
  const offset = order.length === n ? order.indexOf(current) : -1;
  const idx = ((offset < 0 ? current : offset) + delta % n + n) % n;
  return offset < 0 ? idx : order[idx];
}
