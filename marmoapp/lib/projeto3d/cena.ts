// Cena 3D (Three.js) do projeto. Desenha uma Peca3D em medida real, com cotas.
// Só renderiza quando algo muda, para não gastar bateria no celular.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { cabeCooktop, cabeCuba, DIMENSOES, medidasRetas, type Peca3D } from './pecas'
import { PEDRA_NEUTRA, PEDRAS, pintarPedra } from './pedras'

export type Vista = '3d' | 'frente' | 'cima'
export interface FotoPedra { canvas: HTMLCanvasElement; larguraM: number }
export interface OpcoesCena { pedra: string; foto: FotoPedra | null; armario: boolean; ambiente: boolean; cotas: boolean; vista: Vista }

type P2 = [number, number]
interface Borda { a: P2; b: P2; lat: string }
interface CotaPlana { k: string; a: P2; b: P2; o: P2; alto?: boolean; ps?: number }
interface Planta { bordas: Borda[]; cotas: CotaPlana[]; zona: { x0: number; z0: number; prof: number }; junta?: [P2, P2] }

const T = 0.02 // espessura da pedra
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const br = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const cm = (m: number) => `${br(m * 100)} cm`

function planta(p: Peca3D): Planta {
  const d = p.d, c: CotaPlana[] = []
  let P: P2[], N: string[], junta: [P2, P2] | undefined
  if (p.tipo === 'pia_l') {
    // Dois tampos: o 1 encosta na parede do fundo; o 2 sai do canto direito para a frente.
    const w = d.seg1_comprimento, p1 = d.seg1_profundidade, c2 = d.seg2_comprimento, p2 = Math.min(d.seg2_profundidade, w - 0.02), h = p1 + c2, x = w / 2, y = h / 2
    P = [[-x, -y], [x, -y], [x, p1 - y], [x, h - y], [x - p2, h - y], [x - p2, p1 - y], [-x, p1 - y]]
    N = ['fundo', 'canto', 'fundo_seg2', 'direita', 'frente_seg2', 'frente_seg1', 'esquerda']
    junta = [[x - p2, p1 - y], [x, p1 - y]]
    c.push({ k: 'seg1_comprimento', a: [-x, -y], b: [x, -y], o: [0, -1], alto: true, ps: 0.8 }, { k: 'seg1_profundidade', a: [-x, -y], b: [-x, p1 - y], o: [-1, 0], ps: 0.95 },
      { k: 'seg2_comprimento', a: [x, p1 - y], b: [x, h - y], o: [1, 0] }, { k: 'seg2_profundidade', a: [x - p2, h - y], b: [x, h - y], o: [0, 1] })
    return { bordas: liga(P, N), cotas: c, junta, zona: { x0: -x, z0: -y, prof: p1 } }
  }
  if (p.tipo === 'pia_u') {
    const a = d.seg1_profundidade, b = d.seg2_comprimento, e = d.seg3_profundidade, q = d.seg2_profundidade
    const l1 = Math.max(d.seg1_comprimento, q + 0.05), l3 = Math.max(d.seg3_comprimento, q + 0.05), w = a + b + e, x = w / 2, y = Math.max(l1, l3) / 2
    P = [[-x, -y], [x, -y], [x, l3 - y], [x - e, l3 - y], [x - e, q - y], [a - x, q - y], [a - x, l1 - y], [-x, l1 - y]]
    N = ['fundo', '', 'direita', 'frente_seg3', 'frente_seg2', 'frente_seg1', 'esquerda', '']
    c.push({ k: 'seg2_comprimento', a: [a - x, -y], b: [x - e, -y], o: [0, -1], alto: true, ps: 0.8 }, { k: 'seg1_comprimento', a: [-x, -y], b: [-x, l1 - y], o: [-1, 0] },
      { k: 'seg3_comprimento', a: [x, -y], b: [x, l3 - y], o: [1, 0] }, { k: 'seg1_profundidade', a: [-x, l1 - y], b: [a - x, l1 - y], o: [0, 1] },
      { k: 'seg3_profundidade', a: [x - e, l3 - y], b: [x, l3 - y], o: [0, 1] }, { k: 'seg2_profundidade', a: [x - e - 0.02, -y], b: [x - e - 0.02, q - y], o: [0, 0], alto: true })
    return { bordas: liga(P, N), cotas: c, zona: { x0: a - x, z0: -y, prof: q } }
  }
  const [w, prof] = medidasRetas(p), x = w / 2, y = prof / 2
  const zona = { x0: -x, z0: -y, prof }
  P = [[-x, -y], [x, -y], [x, y], [-x, y]]
  N = ['fundo', 'direita', 'frente', 'esquerda']
  if (p.tipo === 'lavatorio_extensao' && d.comp_extensao > 0) {
    N = N.map(l => (l === p.lado ? '' : l))
    if (p.lado === 'esquerda') { const e = -x + d.comp_extensao; zona.x0 = e; c.push({ k: 'comp_extensao', a: [-x, y], b: [e, y], o: [0, 1] }, { k: 'comp_tampo', a: [e, y], b: [x, y], o: [0, 1] }) }
    else { const e = x - d.comp_extensao; c.push({ k: 'comp_tampo', a: [-x, y], b: [e, y], o: [0, 1] }, { k: 'comp_extensao', a: [e, y], b: [x, y], o: [0, 1] }) }
  } else c.push({ k: p.tipo === 'lavatorio_extensao' ? 'comp_tampo' : 'largura' in d && p.tipo !== 'soleira' ? 'largura' : 'comprimento', a: [-x, y], b: [x, y], o: [0, 1] })
  c.push({ k: p.tipo === 'soleira' ? 'largura' : p.tipo === 'bancada_simples' ? 'altura' : 'profundidade', a: [x, -y], b: [x, y], o: [1, 0] })
  return { bordas: liga(P, N), cotas: c, zona }
}
const liga = (P: P2[], N: string[]): Borda[] => P.map((a, k) => ({ a, b: P[(k + 1) % P.length], lat: N[k] }))

/** Desloca cada borda para dentro e refaz os cantos. */
function encolhe(E: Borda[], f: (e: Borda) => number): P2[] {
  const L = E.map(e => { const dx = e.b[0] - e.a[0], dz = e.b[1] - e.a[1], l = Math.hypot(dx, dz), s = f(e); return { x: e.a[0] - (dz / l) * s, z: e.a[1] + (dx / l) * s, dx, dz } })
  return L.map((q, i) => {
    const p = L[(i + L.length - 1) % L.length], D = p.dx * q.dz - p.dz * q.dx
    if (Math.abs(D) < 1e-9) return [q.x, q.z] // bordas em linha reta (canto da pia em L)
    const t = ((q.x - p.x) * q.dz - (q.z - p.z) * q.dx) / D
    return [p.x + p.dx * t, p.z + p.dz * t]
  })
}
const forma = (P: P2[]) => new THREE.Shape(P.map(p => new THREE.Vector2(p[0], -p[1])))
const ret = (x0: number, x1: number, y0: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

/** Perfil (para fora, para cima) corrido ao longo da borda. */
function perfil(e: { a: P2; b: P2 }, pts: P2[], y: number, a0 = 0, a1?: number) {
  const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), d = [(e.b[0] - e.a[0]) / L, (e.b[1] - e.a[1]) / L], n = [d[1], -d[0]]
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), { depth: (a1 ?? L) - a0, bevelEnabled: false })
  const m = new THREE.Matrix4().makeBasis(V(n[0], 0, n[1]), V(0, 1, 0), V(d[0], 0, d[1]))
  m.setPosition(e.a[0] + d[0] * a0, y, e.a[1] + d[1] * a0)
  return g.applyMatrix4(m)
}
const deita = (s: THREE.Shape, h: number, y: number) => new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, y, 0)
const caixa = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z)
function arredondado<S extends THREE.Path>(P: S, w: number, h: number, r: number): S {
  const x = -w / 2, y = -h / 2
  P.moveTo(x + r, y); P.lineTo(x + w - r, y); P.quadraticCurveTo(x + w, y, x + w, y + r); P.lineTo(x + w, y + h - r); P.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  P.lineTo(x + r, y + h); P.quadraticCurveTo(x, y + h, x, y + h - r); P.lineTo(x, y + r); P.quadraticCurveTo(x, y, x + r, y)
  return P
}
const furo = (cx: number, cz: number, w: number, h: number, r: number) => new THREE.Path(arredondado(new THREE.Path(), w, h, r).getPoints(10).map(q => new THREE.Vector2(q.x + cx, q.y - cz)))

/** Projeta a pedra em medida real; o desenho acompanha as quinas. */
function uvPedra(g: THREE.BufferGeometry, topo: number) {
  const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal, u = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    if (ay >= ax && ay >= az) { u[2 * i] = x; u[2 * i + 1] = -z } else if (az >= ax) { u[2 * i] = x; u[2 * i + 1] = -z + y - topo } else { u[2 * i] = x + Math.sign(n.getX(i)) * (topo - y); u[2 * i + 1] = -z }
  }
  q.setAttribute('uv', new THREE.BufferAttribute(u, 2))
  return q
}
function uvMadeira(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) { u[2 * i] = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i); u[2 * i + 1] = p.getY(i) }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2))
  return g
}

export function criarCena(palco: HTMLElement, rotulos: HTMLElement, alturaRodape: () => number) {
  const ren = new THREE.WebGLRenderer({ antialias: true })
  ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  ren.outputEncoding = THREE.sRGBEncoding
  ren.toneMapping = THREE.ACESFilmicToneMapping
  ren.toneMappingExposure = 0.9
  ren.shadowMap.enabled = true
  ren.shadowMap.type = THREE.PCFSoftShadowMap
  ren.domElement.style.cssText = 'display:block;position:absolute;inset:0;touch-action:none'
  palco.prepend(ren.domElement)

  const cena = new THREE.Scene()
  cena.background = new THREE.Color('#dcdee2')
  const pmrem = new THREE.PMREMGenerator(ren)
  const ambiente = pmrem.fromScene(new RoomEnvironment(), 0.04)
  cena.environment = ambiente.texture
  const cam = new THREE.PerspectiveCamera(34, 1, 0.05, 80)
  const ctl = new OrbitControls(cam, ren.domElement)
  ctl.enablePan = false
  const sol = new THREE.DirectionalLight('#fff1da', 1.25)
  sol.position.set(-2.4, 4.4, 3.2)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  sol.shadow.radius = 5; sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.012
  cena.add(sol)

  const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o)
  const mPedra = mat({ roughness: 0.16, envMapIntensity: 0.42 })
  const M = {
    inox: mat({ color: '#a9adb1', metalness: 0.55, roughness: 0.34, envMapIntensity: 0.45, side: THREE.DoubleSide }),
    escuro: mat({ color: '#33363a', metalness: 0.8, roughness: 0.4 }), vidro: mat({ color: '#08090a', roughness: 0.12, envMapIntensity: 0.3 }), anel: mat({ color: '#6d7075', roughness: 0.5 }),
    armario: mat({ color: '#a9835a', roughness: 0.62, envMapIntensity: 0.32 }), vao: mat({ color: '#2b221a', roughness: 0.9, envMapIntensity: 0.3 }), concreto: mat({ color: '#8f8b84', roughness: 0.95, envMapIntensity: 0.35 }),
    parede: mat({ color: '#c9ccd2', roughness: 0.95, envMapIntensity: 0.36 }), piso: mat({ color: '#8f939b', roughness: 0.8, envMapIntensity: 0.32 }),
  }
  const mCota = new THREE.LineBasicMaterial({ color: '#8b6914', depthTest: false })
  const mJunta = new THREE.LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45 })
  const madeira = document.createElement('canvas')
  madeira.width = 256; madeira.height = 64
  const cx2 = madeira.getContext('2d')
  if (cx2) { cx2.fillStyle = '#fff'; cx2.fillRect(0, 0, 256, 64); for (let i = 0; i < 260; i++) { cx2.fillStyle = `rgba(90,55,25,${Math.random() * 0.15})`; cx2.fillRect(Math.random() * 256, 0, Math.random() * 2.5, 64) } }
  const tMadeira = new THREE.CanvasTexture(madeira)
  tMadeira.encoding = THREE.sRGBEncoding; tMadeira.wrapS = tMadeira.wrapT = THREE.RepeatWrapping
  M.armario.map = tMadeira

  let grupo = new THREE.Group(), lw = 0, lh = 0, quadro = 0, vivo = true
  let atual: Peca3D | null = null, op: OpcoesCena | null = null
  let limite: [THREE.Vector3, THREE.Vector3] = [V(-1, 0, -1), V(1, 1, 1)]
  let cotas: { linha: THREE.LineSegments; el: HTMLElement; meio: THREE.Vector3; visivel: boolean }[] = []
  const texturas: Record<string, THREE.Texture> = {}
  let texFoto: { canvas: HTMLCanvasElement; t: THREE.Texture } | null = null

  const pede = () => { if (vivo && !quadro) quadro = requestAnimationFrame(() => { quadro = 0; ren.render(cena, cam); posicionaCotas() }) }
  ctl.addEventListener('change', pede)

  function add(g: THREE.BufferGeometry, m: THREE.Material, sombra = true) {
    const o = new THREE.Mesh(g, m)
    o.castShadow = sombra; o.receiveShadow = true
    grupo.add(o)
    return o
  }
  function textura(o: OpcoesCena) {
    let t: THREE.Texture, w = 2, h = 1
    if (o.pedra === 'foto' && o.foto) {
      if (texFoto?.canvas !== o.foto.canvas) { texFoto?.t.dispose(); texFoto = { canvas: o.foto.canvas, t: new THREE.CanvasTexture(o.foto.canvas) } }
      t = texFoto.t; w = o.foto.larguraM; h = (w * o.foto.canvas.height) / o.foto.canvas.width
    } else t = texturas[o.pedra] ||= new THREE.CanvasTexture(pintarPedra(PEDRAS.find(p => p.id === o.pedra) || PEDRA_NEUTRA, 2048, 1024))
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping
    t.encoding = THREE.sRGBEncoding
    t.anisotropy = ren.capabilities.getMaxAnisotropy()
    t.repeat.set(1 / w, 1 / h)
    if (mPedra.map !== t) { mPedra.map = t; mPedra.needsUpdate = true }
    // De cima, o reflexo da luz esconderia o desenho da pedra.
    mPedra.envMapIntensity = o.vista === 'cima' ? 0.12 : 0.42
    mPedra.roughness = o.vista === 'cima' ? 0.4 : 0.16
  }
  function cota(A: THREE.Vector3, B: THREE.Vector3, texto: string, tick: [number, number, number], vistas: Vista[], ps = 0.5) {
    if (!op?.cotas) return
    const k = V(...tick).multiplyScalar(0.025)
    const linha = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([A, B, A.clone().add(k), A.clone().sub(k), B.clone().add(k), B.clone().sub(k)]), mCota)
    linha.renderOrder = 9
    const visivel = vistas.includes(op.vista)
    linha.visible = visivel
    grupo.add(linha)
    const el = document.createElement('div')
    el.dataset.cota = ''
    el.textContent = texto
    el.hidden = !visivel
    rotulos.append(el)
    cotas.push({ linha, el, meio: A.clone().lerp(B, ps), visivel })
  }
  function posicionaCotas() {
    const v = new THREE.Vector3(), h = lh - alturaRodape()
    for (const q of cotas) {
      if (!q.visivel) continue
      v.copy(q.meio).project(cam)
      const bw = q.el.offsetWidth, bh = q.el.offsetHeight
      const x = Math.min(lw - bw - 6, Math.max(6, ((v.x + 1) / 2) * lw - bw / 2)), y = Math.min(h - bh - 4, Math.max(4, ((1 - v.y) / 2) * lh - bh / 2))
      q.el.style.transform = `translate(${x | 0}px,${y | 0}px)`
    }
  }
  const textoDim = (p: Peca3D, k: string) => {
    const D = DIMENSOES[p.tipo][k], v = p.d[k]
    return D.un === 'm' ? cm(v) : D.un === 'cm' ? `${br(v)} cm` : `${v} ${v > 1 ? 'degraus' : 'degrau'}`
  }

  function tampo(p: Peca3D, o: OpcoesCena) {
    const { bordas: E, cotas: C, zona: z, junta } = planta(p), sol3 = p.tipo === 'soleira', lav = p.tipo.startsWith('lav'), y = sol3 ? T : p.altura
    const xs = E.map(e => e.a[0]), zs = E.map(e => e.a[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Z0 = Math.min(...zs), Z1 = Math.max(...zs)
    const contorno = forma(E.map(e => e.a)), dc = Math.min(lav ? 0.32 : 0.4, z.prof - 0.17), zc = z.z0 + z.prof - (z.prof - dc) * 0.42 - dc / 2, xc = z.x0 + p.posCuba
    const uma = lav ? 0.44 : 0.5
    const cubas: P2[] = !cabeCuba(p) ? [] : p.cuba === 'dupla' ? [[xc - 0.21, 0.38], [xc + 0.21, 0.38]]
      : Array.from({ length: p.cuba === 'pedra' ? p.qtdCubas : 1 }, (_, i, n = p.cuba === 'pedra' ? p.qtdCubas : 1): P2 => [xc + (i - (n - 1) / 2) * (uma + 0.06), uma])
    const dePedra = p.cuba === 'pedra', rc = dePedra ? 0.012 : lav ? 0.13 : 0.05, fund = lav ? 0.13 : 0.18, mc = dePedra ? mPedra : M.inox
    for (const [x, w] of cubas) {
      contorno.holes.push(furo(x, zc, w, dc, rc))
      const anel = arredondado(new THREE.Shape(), w + 0.024, dc + 0.024, rc + 0.01)
      anel.holes.push(furo(0, 0, w - 0.002, dc - 0.002, rc))
      add(uvPedra(deita(anel, fund, y - T - fund).translate(x, 0, zc), y), mc)
      add(uvPedra(deita(arredondado(new THREE.Shape(), w + 0.02, dc + 0.02, rc), 0.006, y - T - fund - 0.004).translate(x, 0, zc), y), mc)
      add(new THREE.CylinderGeometry(0.038, 0.038, 0.004, 32).translate(x, y - T - fund + 0.004, zc), M.inox)
      add(new THREE.CylinderGeometry(0.024, 0.024, 0.005, 24).translate(x, y - T - fund + 0.005, zc), M.escuro)
    }
    add(uvPedra(deita(contorno, T, y - T), y), mPedra)
    if (junta) grupo.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(junta.map(q => V(q[0], y + 0.0008, q[1]))), mJunta))
    const torneiras = p.cuba === 'dupla' && cubas.length ? [xc] : cubas.map(q => q[0])
    for (const x of torneiras) {
      const k = lav ? 0.72 : 1, q = zc - dc / 2 - 0.045
      add(new THREE.CylinderGeometry(0.025, 0.027, 0.012, 28).translate(x, y + 0.006, q), M.inox)
      const curva = new THREE.CatmullRomCurve3(([[0, 0], [0, 0.14], [0, 0.25], [0.03, 0.315], [0.09, 0.335], [0.15, 0.31], [0.17, 0.25], [0.172, 0.21]] as P2[]).map(t => V(x, y + t[1] * k, q + t[0] * k)))
      add(new THREE.TubeGeometry(curva, 60, 0.0115, 16), M.inox)
      add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.075, 12).rotateZ(Math.PI / 2 - 0.35).translate(x + 0.045, y + 0.075, q), M.inox)
    }
    // No canto da pia em L o frontão continua quando os dois tampos têm frontão.
    const hSaia = (l: string) => p.saia[l] || 0
    const hFrontao = (l: string) => (l === 'canto' ? Math.min(p.frontao.fundo || 0, p.frontao.fundo_seg2 || 0) : p.frontao[l] || 0)
    for (const e of E) {
      const hs = hSaia(e.lat), hf = hFrontao(e.lat)
      if (hs > T) add(uvPedra(perfil(e, ret(-T, 0, -hs, -T), y), y), mPedra)
      if (hf > 0) add(uvPedra(perfil(e, ret(-T, 0, 0, hf), y), y), mPedra)
    }
    if (cabeCooktop(p)) {
      const x = z.x0 + p.posCooktop, d = Math.min(0.5, z.prof - 0.1), q = z.z0 + z.prof / 2 + 0.01
      add(deita(arredondado(new THREE.Shape(), 0.58, d, 0.012), 0.006, y).translate(x, 0, q), M.vidro)
      for (const [a, b, r] of [[-0.15, -0.25, 0.085], [0.15, -0.25, 0.07], [-0.15, 0.2, 0.07], [0.15, 0.2, 0.09]]) add(new THREE.RingGeometry(r - 0.0025, r, 48).rotateX(-Math.PI / 2).translate(x + a, y + 0.0068, q + b * d), M.anel, false)
    }
    const parede = (l: string) => l === 'fundo', contraParede = (l: string) => l === 'fundo_seg2' || l === 'canto'
    const menor = Math.min(...E.filter(e => !parede(e.lat) && !contraParede(e.lat)).map(e => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])))
    if (!sol3 && o.armario && menor > 0.18) {
      const P = encolhe(E, e => (parede(e.lat) ? 0.001 : contraParede(e.lat) ? 0.02 : 0.05)), R = encolhe(E, e => (parede(e.lat) ? 0.001 : contraParede(e.lat) ? 0.02 : 0.1)), y1 = y - T - 0.002, corpo = forma(P)
      for (const [x, w] of cubas) corpo.holes.push(furo(x, zc, w + 0.03, dc + 0.03, rc + 0.01))
      add(deita(corpo, y1 - 0.1, 0.1), M.vao)
      add(deita(forma(R), 0.1, 0), M.vao)
      P.forEach((a, k) => {
        const e = E[k]
        if (parede(e.lat)) return
        const s = { a, b: P[(k + 1) % P.length] }, l = Math.hypot(s.b[0] - a[0], s.b[1] - a[1]), frente = e.lat.startsWith('frente'), n = frente ? Math.max(1, Math.round(l / 0.5)) : 1, w = l / n
        const h = y1 - 0.1 - (frente ? Math.max(hSaia(e.lat) - T, 0) + 0.02 : 0)
        if (l < 0.05 || h < 0.05) return
        for (let j = 0; j < n; j++) add(uvMadeira(perfil(s, ret(0, 0.018, 0, h), 0.1, j * w + 0.0025, (j + 1) * w - 0.0025)), M.armario)
      })
    }
    if (o.ambiente) {
      if (!sol3) add(new THREE.PlaneGeometry(24, 5).translate(0, 2.5, Z0 - 0.001), M.parede, false)
      add(new THREE.PlaneGeometry(24, 14).rotateX(-Math.PI / 2).translate(0, -0.0005, sol3 ? 0 : 7 + Z0), M.piso, false)
    }
    const mF = Math.max(0, ...Object.values(p.frontao)), mS = Math.max(0, ...Object.values(p.saia)), of = 0.1, pe = sol3 ? 0 : o.armario || o.vista !== '3d' ? 0 : y - 0.25
    limite = [V(X0 - of - 0.03, o.vista === 'cima' ? y : pe, o.vista === 'cima' ? Z0 - 0.15 : Z0), V(X1 + of, y + Math.max(mF, cubas.length && o.vista !== 'cima' ? (lav ? 0.25 : 0.34) : 0), Z1 + of)]
    for (const q of C) {
      const acima = q.alto && o.vista !== 'cima', Y = y + (acima && q.o[1] ? mF + 0.05 : 0.002), f = acima ? 0 : of, lateral = Math.abs(q.a[1] - q.b[1]) > 1e-6
      if (o.vista === 'frente' && !lateral && q.o[1] > 0) { const yb = y - Math.max(mS, T) - 0.07; cota(V(q.a[0], yb, Z1), V(q.b[0], yb, Z1), textoDim(p, q.k), [0, 1, 0], ['frente'], q.ps) }
      else cota(V(q.a[0] + q.o[0] * f, Y, q.a[1] + q.o[1] * f), V(q.b[0] + q.o[0] * f, Y, q.b[1] + q.o[1] * f), textoDim(p, q.k), q.o[1] ? [0, 0, 1] : [1, 0, 0], lateral ? ['3d', 'cima'] : ['3d', 'cima', 'frente'], acima || q.o[0] < 0 ? q.ps : 0.5)
    }
    const zE = E[E.length - 1].a[1]
    if (!sol3) cota(V(X0 - 0.09, 0, zE), V(X0 - 0.09, y, zE), cm(y), [1, 0, 0], ['3d', 'frente'])
    if (mF) cota(V(X0 - 0.09, y, Z0 + T), V(X0 - 0.09, y + mF, Z0 + T), `frontão ${cm(mF)}`, [1, 0, 0], ['3d', 'frente'])
    if (mS) cota(V(X1 + 0.05, y - mS, Z1), V(X1 + 0.05, y, Z1), `saia ${cm(mS)}`, [1, 0, 0], ['frente'])
    if (cubas.length) cota(V(z.x0, y, Z0 - 0.09), V(xc, y, Z0 - 0.09), `cuba a ${cm(p.posCuba)}`, [0, 0, 1], ['cima'])
  }

  function nicho(p: Peca3D, o: OpcoesCena) {
    const { largura: l, altura: h, profundidade: pr } = p.d, y0 = 1.1, topo = y0 + h
    const P = (w: number, a: number, d: number, x: number, y: number, z: number) => add(uvPedra(caixa(w, a, d, x, y, z), topo), mPedra)
    P(T, h, pr, -l / 2 + T / 2, y0 + h / 2, pr / 2); P(T, h, pr, l / 2 - T / 2, y0 + h / 2, pr / 2)
    P(l, T, pr, 0, y0 + T / 2, pr / 2); P(l, T, pr, 0, topo - T / 2, pr / 2)
    if (p.fundo) P(l, h, 0.012, 0, y0 + h / 2, 0.006)
    if (o.ambiente) {
      const w = forma([[-5, 0], [5, 0], [5, -4], [-5, -4]])
      w.holes.push(new THREE.Path([[-l / 2, y0], [l / 2, y0], [l / 2, topo], [-l / 2, topo]].map(q => new THREE.Vector2(q[0], q[1]))))
      add(new THREE.ShapeGeometry(w).translate(0, 0, pr - 0.001), M.parede, false)
      add(new THREE.PlaneGeometry(l + 0.1, h + 0.1).translate(0, y0 + h / 2, -0.002), M.parede, false)
    }
    const s = p.saia, e = s.esquerda || 0, d = s.direita || 0, mx = Math.max(0, ...Object.values(s))
    if (e) P(e, h, T, -(l + e) / 2, y0 + h / 2, pr + T / 2)
    if (d) P(d, h, T, (l + d) / 2, y0 + h / 2, pr + T / 2)
    if (s.superior) P(l + e + d, s.superior, T, (d - e) / 2, topo + s.superior / 2, pr + T / 2)
    if (s.inferior) P(l + e + d, s.inferior, T, (d - e) / 2, y0 - s.inferior / 2, pr + T / 2)
    const f = mx + 0.06
    limite = [V(-l / 2 - mx - 0.05, y0 - f - 0.02, o.vista === 'cima' ? 0 : pr), V(l / 2 + f, topo + mx + 0.05, pr + 0.02)]
    cota(V(-l / 2, y0 - f, pr), V(l / 2, y0 - f, pr), textoDim(p, 'largura'), [0, 1, 0], ['3d', 'frente', 'cima'])
    cota(V(l / 2 + f, y0, pr), V(l / 2 + f, topo, pr), textoDim(p, 'altura'), [1, 0, 0], ['3d', 'frente'])
    cota(V(-l / 2 + T, y0 + T, 0), V(-l / 2 + T, y0 + T, pr), `fundo ${textoDim(p, 'profundidade')}`, [1, 0, 0], ['3d'])
    cota(V(l / 2 + f, topo, 0), V(l / 2 + f, topo, pr), textoDim(p, 'profundidade'), [1, 0, 0], ['cima'])
  }

  function escada(p: Peca3D, o: OpcoesCena) {
    const w = p.d.largura, n = Math.round(p.d.num_degraus), pi = p.d.largura_piso / 100, es = p.d.altura_espelho / 100, H = n * es, D = n * pi
    for (let j = 0; j < n; j++) {
      const y = (j + 1) * es, z = D / 2 - (j + 0.5) * pi
      add(caixa(w - 0.002, y - T, pi, 0, (y - T) / 2, z - T), M.concreto)
      add(uvPedra(caixa(w, T, pi + 0.02, 0, y - T / 2, z + 0.01), y), mPedra)
      add(uvPedra(caixa(w, es - T, T, 0, y - T - (es - T) / 2, z + pi / 2 - T / 2), y), mPedra)
      for (const [k, s] of [['esquerda', -1], ['direita', 1]] as [string, number][]) {
        const x = s * (w / 2 + T / 2), a = Math.min(y, p.saia[k] || 0), f = p.frontao[k] || 0
        if (a) add(uvPedra(caixa(T, a, pi, x, y - a / 2, z), y), mPedra)
        if (f) add(uvPedra(caixa(T, f, pi, x - s * T, y + f / 2, z), y), mPedra)
      }
    }
    if (o.ambiente) add(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2).translate(0, -0.0005, 0), M.piso, false)
    limite = [V(-w / 2 - 0.2, 0, -D / 2), V(w / 2 + 0.2, H + Math.max(0, ...Object.values(p.frontao)), D / 2 + 0.15)]
    cota(V(-w / 2, 0, D / 2 + 0.12), V(w / 2, 0, D / 2 + 0.12), textoDim(p, 'largura'), [0, 0, 1], ['3d', 'cima', 'frente'])
    cota(V(w / 2 + 0.12, es, D / 2), V(w / 2 + 0.12, es, D / 2 - pi), `piso ${textoDim(p, 'largura_piso')}`, [1, 0, 0], ['3d', 'cima'])
    cota(V(-w / 2 - 0.1, 0, D / 2), V(-w / 2 - 0.1, es, D / 2), `espelho ${textoDim(p, 'altura_espelho')}`, [1, 0, 0], ['3d', 'frente'])
    cota(V(-w / 2 - 0.1, 0, -D / 2), V(-w / 2 - 0.1, H, -D / 2), textoDim(p, 'num_degraus'), [1, 0, 0], ['3d', 'frente'], 0.92)
  }

  function enquadra() {
    if (!lw || !atual || !op) return
    const topo = 58, pe = alturaRodape(), util = Math.max(110, lh - topo - pe), tg = Math.tan((17 * Math.PI) / 180), b = limite
    cam.aspect = lw / lh
    cam.setViewOffset(lw, lh, 0, (pe - topo) / 2, lw, lh)
    const tv = ((tg * util) / lh) * 0.97, th = ((tg * lw) / lh) * (1 - 36 / lw)
    const parede = op.ambiente && atual.tipo !== 'soleira' && atual.tipo !== 'escada'
    const dir = (op.vista === 'cima' ? V(0, 1, 0.001) : op.vista === 'frente' ? V(0, 0.06, 1) : atual.tipo === 'nicho' ? V(0.45, 0.25, 1) : V(0.42, 0.48, 1)).normalize()
    const alvo = b[0].clone().lerp(b[1], 0.5), r = V(0, 1, 0).cross(dir).normalize(), u = dir.clone().cross(r)
    let dist = 0.5
    for (const x of [b[0].x, b[1].x]) for (const y of [b[0].y, b[1].y]) for (const z of [b[0].z, b[1].z]) {
      const c = V(x, y, z).sub(alvo), f = c.dot(dir)
      dist = Math.max(dist, Math.abs(c.dot(r)) / th + f, Math.abs(c.dot(u)) / tv + f)
    }
    cam.position.copy(alvo).addScaledVector(dir, dist)
    ctl.target.copy(alvo)
    ctl.minDistance = 0.35; ctl.maxDistance = dist * 1.8; ctl.maxPolarAngle = Math.PI / 2 - 0.02
    ctl.minAzimuthAngle = parede ? -1.45 : -Infinity; ctl.maxAzimuthAngle = parede ? 1.45 : Infinity
    cam.far = Math.max(80, dist * 4)
    cam.updateProjectionMatrix()
    // A sombra acompanha o tamanho da peça (escadas podem ter vários metros).
    const raio = Math.max(3.2, b[0].distanceTo(b[1]) * 0.75), s = sol.shadow.camera
    sol.target.position.copy(alvo); sol.position.copy(alvo).add(V(-2.4, 4.4, 3.2).normalize().multiplyScalar(raio * 2)); sol.target.updateMatrixWorld()
    s.left = s.bottom = -raio; s.right = s.top = raio; s.near = 0.1; s.far = raio * 4; s.updateProjectionMatrix()
    ctl.update(); pede()
  }

  function limpaGrupo() { cena.remove(grupo); grupo.traverse(o => { const g = (o as THREE.Mesh).geometry; if (g) g.dispose() }) }
  const obs = new ResizeObserver(() => { const w = palco.clientWidth, h = palco.clientHeight; if (!w || !h || (w === lw && h === lh)) return; lw = w; lh = h; ren.setSize(w, h); enquadra() })
  obs.observe(palco)
  cena.add(sol.target)

  return {
    mostrar(p: Peca3D, o: OpcoesCena, reenquadrar: boolean) {
      atual = p; op = o
      textura(o)
      limpaGrupo(); grupo = new THREE.Group(); cena.add(grupo)
      rotulos.replaceChildren(); cotas = []
      if (p.tipo === 'nicho') nicho(p, o); else if (p.tipo === 'escada') escada(p, o); else tampo(p, o)
      if (reenquadrar) enquadra()
      pede()
    },
    enquadrar: enquadra,
    destruir() {
      vivo = false; cancelAnimationFrame(quadro); obs.disconnect(); ctl.dispose(); limpaGrupo(); rotulos.replaceChildren()
      Object.values(texturas).forEach(t => t.dispose()); texFoto?.t.dispose(); tMadeira.dispose(); ambiente.dispose(); pmrem.dispose()
      ;[mPedra, mCota, mJunta, ...Object.values(M)].forEach(m => m.dispose())
      ren.dispose(); ren.forceContextLoss(); ren.domElement.remove()
    },
  }
}
export type Cena3D = ReturnType<typeof criarCena>
