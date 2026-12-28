// Pedras simuladas por computador. O cadastro de materiais ainda não tem foto,
// então o nome da pedra é ligado à simulação mais próxima.
export interface Pedra3D {
  id: string
  nome: string
  termos: string[]
  base: string
  nuvem: [string, string]
  faixas?: string[]
  graos: [string, number, number][]
}

export const PEDRAS: Pedra3D[] = [
  { id: 'sg', nome: 'Preto São Gabriel', termos: ['sao gabriel'], base: '#131416', nuvem: ['#1c1d20', '#0c0d0e'], graos: [['#26282b', 26000, 3.4], ['#3a3d41', 9000, 2.6], ['#63676b', 2600, 1.8], ['#050506', 12000, 3.6]] },
  { id: 'ub', nome: 'Verde Ubatuba', termos: ['ubatuba'], base: '#1a231d', nuvem: ['#26332a', '#101612'], graos: [['#2d3b30', 15000, 5], ['#0c110e', 11000, 5], ['#48573f', 5000, 4], ['#6d5f38', 2600, 3.4], ['#8b9484', 900, 2]] },
  { id: 'da', nome: 'Branco Dallas', termos: ['dallas'], base: '#d9d6d1', nuvem: ['#e9e7e3', '#c4c0bc'], graos: [['#efeeeb', 11000, 5.5], ['#b5b0ad', 9000, 4.4], ['#8d8788', 3600, 3], ['#54343f', 3000, 3.6], ['#2f2629', 1700, 2.8]] },
  { id: 'it', nome: 'Branco Itaúnas', termos: ['itaunas'], base: '#e4dfd3', nuvem: ['#f1ede4', '#cfc7b8'], graos: [['#f3f0e8', 10000, 5], ['#cfc8ba', 9000, 4.6], ['#aaa497', 3200, 3], ['#8d5b48', 1100, 2.6], ['#6b665e', 900, 2.2]] },
  { id: 'oc', nome: 'Cinza Ocre', termos: ['cinza ocre'], base: '#a8a59c', nuvem: ['#b9b6ac', '#918e86'], graos: [['#c4c1b8', 12000, 5], ['#85827b', 9000, 4.4], ['#b3935a', 3600, 4], ['#5d5b57', 3200, 2.8], ['#3b3a38', 1200, 2.2]] },
  { id: 'tr', nome: 'Travertino Nacional', termos: ['travertino'], base: '#d6c4a4', nuvem: ['#e3d4b8', '#c2ac88'], faixas: ['#c4ad87', '#e6d8bd', '#b89d74'], graos: [['#a98f68', 900, 2.4], ['#8f7753', 260, 2.6]] },
  { id: 'ar', nome: 'Ardósia', termos: ['ardosia'], base: '#4b5053', nuvem: ['#575c5f', '#404548'], graos: [['#555a5d', 5000, 5], ['#434749', 5000, 5]] },
]
export const PEDRA_NEUTRA: Pedra3D = { id: 'neutra', nome: 'Cor neutra', termos: [], base: '#b9b9b7', nuvem: ['#c3c3c1', '#adadab'], graos: [['#c6c6c4', 6000, 4], ['#a5a5a3', 5000, 3.6]] }

const limpa = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Pedra simulada para um nome do cadastro, ou null quando não temos imagem. */
export function pedraPorNome(nome?: string | null): Pedra3D | null {
  if (!nome) return null
  const n = limpa(nome)
  return PEDRAS.find(p => p.termos.some(t => n.includes(t))) || null
}

/** Textura de 2 × 1 m. `zoom` amplia o desenho para as amostras. */
export function pintarPedra(p: Pedra3D, w: number, h: number, zoom = 1): HTMLCanvasElement {
  let s = 7
  for (const ch of p.id) s = (s * 31 + ch.charCodeAt(0)) | 0
  const R = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const x = c.getContext('2d')
  if (!x) return c
  x.fillStyle = p.base; x.fillRect(0, 0, w, h)
  for (const [q, a] of p.faixas ? [[6, 0.5]] : [[14, 0.55], [40, 0.4]]) {
    const n = document.createElement('canvas')
    n.width = q; n.height = q / 2
    const y = n.getContext('2d')
    if (!y) continue
    for (let i = 0; i < q; i++) for (let j = 0; j < q / 2; j++) { y.globalAlpha = R(); y.fillStyle = p.nuvem[R() < 0.5 ? 0 : 1]; y.fillRect(i, j, 1, 1) }
    x.globalAlpha = a; x.imageSmoothingQuality = 'high'; x.drawImage(n, 0, 0, w * zoom, h * zoom)
  }
  if (p.faixas) for (let i = 0; i < 90; i++) {
    x.globalAlpha = 0.08 + R() * 0.28; x.strokeStyle = p.faixas[(R() * 3) | 0]; x.lineWidth = ((1 + R() * R() * 22) * h / 1024) * zoom
    const y = R() * h, f = R() * 6, k = ((6 * h) / 1024) * zoom
    x.beginPath()
    for (let X = 0; X <= w; X += w / 40) x.lineTo(X, y + Math.sin((X / w) * 7 + f) * k + Math.sin((X / w) * 19 + f * 3) * k * 0.5)
    x.stroke()
  }
  for (const [cor, n, r] of p.graos) {
    x.fillStyle = cor
    const k = (n * w * h) / 2097152
    for (let i = 0; i < k; i++) {
      x.globalAlpha = 0.35 + R() * 0.6
      const X = R() * w, Y = R() * h, z = r * (0.4 + R() * R() * 2), v = 3 + ((R() * 4) | 0), o = R() * 6.3
      x.beginPath()
      for (let j = 0; j < v; j++) { const a = o + (j * 6.283) / v, d = z * (0.5 + R() * 0.8); x.lineTo(X + Math.cos(a) * d * (p.faixas ? 2.6 : 1.15), Y + Math.sin(a) * d) }
      x.fill()
    }
  }
  return c
}
