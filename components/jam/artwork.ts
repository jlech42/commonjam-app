import type { Project } from '@/lib/jam'

// Changes whenever the text or cover on a share card would change. It keeps a
// stale card from being served and refreshes copies cached by other sites.
export function cardVersion(p: Pick<Project, 'title' | 'maker' | 'finder' | 'image' | 'demo'>) {
  let hash = 2166136261
  for (const char of JSON.stringify(['first-two', p.title, p.maker, p.finder, p.image, p.demo]))
    hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619)
  return (hash >>> 0).toString(16).padStart(8, '0')
}

// Both feed tiles and downloaded share cards use the same sprite coordinates.
export function tile(image: string | undefined) {
  const index = Number(image)
  if (index >= 120) return { file: 'launch-picks.svg', name: ' launch-picks', size: 3, cell: index - 120 }
  if (index >= 100) return { file: 'help-picks.svg', name: ' help-picks', size: 4, cell: index - 100 }
  if (index >= 90) return { file: 'github-picks.svg', name: ' github-picks', size: 3, cell: index - 90 }
  if (index >= 70) return { file: 'december.svg', name: index === 70 ? ' december subway' : ' december', size: 4, cell: index - 70 }
  if (index >= 60) return { file: 'discover.webp', name: ' discover', size: 3, cell: index - 60 }
  if (index >= 25) return { file: 'finds.webp', name: ' finds', size: 6, cell: index - 25 }
  if (index >= 9) return { file: 'prints.webp', name: ' prints', size: 4, cell: index - 9 }
  return { file: 'projects.webp', name: '', size: 3, cell: index }
}
