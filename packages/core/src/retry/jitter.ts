export type JitterStrategy = 'none' | 'full' | 'equal';

export function applyJitter(delay: number, strategy: JitterStrategy, random = Math.random): number {
  switch (strategy) {
    case 'none':
      return delay;
    case 'full':
      return Math.floor(random() * delay);
    case 'equal': {
      const half = delay / 2;
      return Math.floor(half + random() * half);
    }
  }
}
