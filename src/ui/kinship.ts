import { type Graph, type Move, pairKey, type Relation } from '../data/graph'

const UP = ['', 'pai/mãe', 'avô/avó', 'bisavô/bisavó', 'trisavô/trisavó']
const DEGREE = ['', '', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo', 'oitavo']
const DOWN = ['', 'filho(a)', 'neto(a)', 'bisneto(a)', 'trineto(a)']

/** The name of a blood relative this many generations up and then down, or null when there is no short one. */
function bloodName(up: number, down: number, half: boolean): string | null {
  if (down === 0) return UP[up] || null
  if (up === 0) return DOWN[down] ?? null
  if (up === 1 && down === 1) return half ? 'meio-irmão/meia-irmã' : 'irmão/irmã'
  if (down === 1) return up === 2 ? 'tio(a)' : up === 3 ? 'tio(a)-avô(ó)' : null
  if (up === 1) return down === 2 ? 'sobrinho(a)' : down === 3 ? 'sobrinho(a)-neto(a)' : null
  // Cousins: children of brothers and sisters are "direitos"; each generation further away,
  // on either side, adds a degree (a first cousin's child is "em segundo grau", as are the
  // children of two first cousins).
  const degree = Math.max(up, down) - 1
  return degree === 1 ? 'primo(a) direito(a)' : `primo(a) em ${DEGREE[degree] ?? `${degree}.º`} grau`
}

const LETTER: Record<Move, string> = { up: 'U', down: 'D', partner: 'P' }

/** Family by marriage with a name of its own, by the way there: P for a partner, U up to a parent, D down to a child. */
const BY_MARRIAGE: Record<string, [now: string, ended: string]> = {
  P: ['companheiro(a)', 'ex-companheiro(a)'],
  PU: ['sogro/sogra', 'ex-sogro/ex-sogra'],
  DP: ['genro/nora', 'ex-genro/ex-nora'],
  PUD: ['cunhado(a)', 'ex-cunhado(a)'],
  UDP: ['cunhado(a)', 'ex-cunhado(a)'],
  PUDP: ['concunhado(a)', 'ex-concunhado(a)'],
  UP: ['padrasto/madrasta', 'ex-padrasto/ex-madrasta'],
  PD: ['enteado(a)', 'ex-enteado(a)'],
}

/**
 * What the person at the end of this way is to the one at its start ("sobrinho(a)"), or null when
 * there is no short name for it. Nobody's gender is recorded, so both forms are given.
 *
 * @param half the brothers or sisters on the way have only one parent in common
 * @param ended a couple on the way has separated
 */
export function kinshipName(moves: readonly Move[], { half = false, ended = false } = {}): string | null {
  const way = moves.map((move) => LETTER[move]).join('')
  const named = BY_MARRIAGE[way]
  if (named) return named[ended ? 1 : 0]
  // A partner's relatives and relatives' partners are called what the relative is, "por afinidade".
  const [, before, ups, downs, after] = /^(P?)(U*)(D*)(P?)$/.exec(way) ?? []
  if (ups === undefined || (before && after)) return null
  const blood = bloodName(ups.length, downs.length, half)
  if (!before && !after) return blood
  return blood && !ended ? `${blood} por afinidade` : null
}

/** One part of the answer: the person before is `kin` of the person `of`. */
export interface KinshipLink {
  kin: string
  of: string
}

/**
 * What the second person is to the first, from the second back to the first. One link when there is
 * a name for it (a "sogro/sogra" of the first); otherwise as few as it takes, through the people
 * on the way: a "sogro/sogra" of somebody who is a "primo(a) direito(a)" of the first.
 */
export function kinshipLinks(graph: Pick<Graph, 'separated'>, { path, moves, halves }: Relation): KinshipLink[] {
  // The best way to say who each person on the way is, from the first person on. A name "por
  // afinidade" is better than two links, but between ways of two links the plainer names win.
  const best: { cost: number; links: KinshipLink[] }[] = [{ cost: 0, links: [] }]
  for (let to = 1; to < path.length; to++) {
    for (let from = 0; from < to; from++) {
      const inside = path.slice(from, to + 1)
      const kin = kinshipName(moves.slice(from, to), {
        half: inside.slice(1, -1).some((id) => halves.has(id)),
        ended: inside.some(
          (id, i) => i > 0 && moves[from + i - 1] === 'partner' && graph.separated.has(pairKey(inside[i - 1], id)),
        ),
      })
      if (!kin) continue
      const cost = best[from].cost + (kin.endsWith('por afinidade') ? 3 : 2)
      if (!best[to] || cost < best[to].cost) best[to] = { cost, links: [{ kin, of: path[from] }, ...best[from].links] }
    }
  }
  return best[path.length - 1].links
}
