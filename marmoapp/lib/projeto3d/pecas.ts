// Projeto em 3D: transforma o item do orçamento em uma peça desenhável.
// Só leitura: nada aqui grava no banco. As áreas usam as mesmas regras de
// calcArea() das telas de criar/editar orçamento.
import type { OrcamentoItem } from '@/lib/types'

export type TipoPeca3D =
  | 'pia_retangular' | 'pia_l' | 'pia_u' | 'bancada_simples' | 'lavatorio_simples'
  | 'lavatorio_extensao' | 'soleira' | 'nicho' | 'escada'

export type Cuba = 'nao' | 'inox' | 'dupla' | 'pedra'

export interface Peca3D {
  tipo: TipoPeca3D
  /** metros; na escada, num_degraus é quantidade e largura_piso/altura_espelho são cm */
  d: Record<string, number>
  /** altura (m) por lateral; lateral ausente = sem saia/frontão */
  saia: Record<string, number>
  frontao: Record<string, number>
  lado: string
  fundo: boolean
  altura: number
  cuba: Cuba
  qtdCubas: number
  /** distância (m) do centro até a esquerda do tampo principal */
  posCuba: number
  cooktop: boolean
  posCooktop: number
}

export const NOME_PECA: Record<TipoPeca3D, string> = {
  pia_retangular: 'Pia retangular', pia_l: 'Pia em L', pia_u: 'Pia em U', bancada_simples: 'Bancada',
  lavatorio_simples: 'Lavatório', lavatorio_extensao: 'Lavatório com extensão',
  soleira: 'Soleira ou peitoril', nicho: 'Nicho', escada: 'Escada',
}

export interface Dim { rotulo: string; min: number; max: number; un: 'm' | 'cm' | '' }
const dm = (rotulo: string, min: number, max: number, un: Dim['un'] = 'm'): Dim => ({ rotulo, min, max, un })

export const DIMENSOES: Record<TipoPeca3D, Record<string, Dim>> = {
  bancada_simples: { largura: dm('Comprimento', 0.1, 8), altura: dm('Profundidade', 0.05, 3) },
  pia_retangular: { largura: dm('Comprimento', 0.3, 8), profundidade: dm('Profundidade', 0.2, 2) },
  pia_l: {
    seg1_comprimento: dm('Tampo 1, comprimento', 0.3, 8), seg1_profundidade: dm('Tampo 1, profundidade', 0.2, 1.5),
    seg2_comprimento: dm('Tampo 2, comprimento', 0.1, 6), seg2_profundidade: dm('Tampo 2, profundidade', 0.2, 1.5),
  },
  pia_u: {
    seg1_comprimento: dm('Tampo 1, comprimento', 0.3, 6), seg1_profundidade: dm('Tampo 1, profundidade', 0.2, 1.5),
    seg2_comprimento: dm('Tampo 2, comprimento', 0.3, 8), seg2_profundidade: dm('Tampo 2, profundidade', 0.2, 1.5),
    seg3_comprimento: dm('Tampo 3, comprimento', 0.3, 6), seg3_profundidade: dm('Tampo 3, profundidade', 0.2, 1.5),
  },
  lavatorio_simples: { comprimento: dm('Comprimento', 0.2, 5), profundidade: dm('Profundidade', 0.15, 1.5) },
  lavatorio_extensao: {
    comp_tampo: dm('Comprimento do tampo', 0.2, 5), comp_extensao: dm('Comprimento da extensão', 0, 4),
    profundidade: dm('Profundidade', 0.15, 1.5),
  },
  soleira: { comprimento: dm('Comprimento', 0.05, 8), largura: dm('Largura', 0.02, 2) },
  nicho: { largura: dm('Largura', 0.05, 3), altura: dm('Altura', 0.05, 2.5), profundidade: dm('Profundidade', 0.03, 0.8) },
  escada: {
    largura: dm('Largura da peça', 0.2, 5), num_degraus: dm('Número de degraus', 1, 60, ''),
    largura_piso: dm('Largura do piso', 5, 80, 'cm'), altura_espelho: dm('Altura do espelho', 5, 40, 'cm'),
  },
}

export const NOME_LATERAL: Record<string, string> = {
  esquerda: 'Esquerda', direita: 'Direita', frente: 'Frente', fundo: 'Fundo', superior: 'Superior', inferior: 'Inferior',
  frente_seg1: 'Frente tampo 1', frente_seg2: 'Frente tampo 2', frente_seg3: 'Frente tampo 3', fundo_seg2: 'Fundo tampo 2',
}

export function lateraisDe(tipo: TipoPeca3D, lado: string): string[] {
  if (tipo === 'nicho') return ['superior', 'inferior', 'esquerda', 'direita']
  if (tipo === 'escada') return ['esquerda', 'direita']
  if (tipo === 'pia_l') return ['frente_seg1', 'frente_seg2', 'fundo', 'fundo_seg2', 'esquerda', 'direita']
  if (tipo === 'pia_u') return ['frente_seg1', 'frente_seg2', 'frente_seg3', 'fundo', 'esquerda', 'direita']
  const todas = ['frente', 'fundo', 'esquerda', 'direita']
  return tipo === 'lavatorio_extensao' ? todas.filter(l => l !== lado) : todas
}

export const temMovel = (t: TipoPeca3D) => t !== 'soleira' && t !== 'nicho' && t !== 'escada'
export const temCuba = (t: TipoPeca3D) => t.startsWith('pia') || t.startsWith('lav')
export const ehTipo3D = (t?: string | null): t is TipoPeca3D => !!t && t in NOME_PECA

// Alguns itens antigos têm centímetros digitados no campo de metros (ex.: largura 20, saia 4).
// Comprimento nunca é convertido: soleira de 9 a 23 m corridos é comum.
const emMetros = (v: number, limite: number) => (v >= limite ? v / 100 : v)
const EH_FUNDURA = (tipo: TipoPeca3D, k: string) => k.includes('profundidade') || (tipo === 'soleira' && k === 'largura') || (tipo === 'bancada_simples' && k === 'altura')

/** Lê o item salvo. Devolve null quando o tipo não tem desenho ou falta medida. */
export function pecaDoItem(item: OrcamentoItem): Peca3D | null {
  if (item.tipo !== 'material' || !ehTipo3D(item.tipo_peca)) return null
  const tipo = item.tipo_peca
  const ex = item.dados_extras || {}
  const d: Record<string, number> = {}
  for (const k of Object.keys(DIMENSOES[tipo])) {
    const daColuna = tipo === 'bancada_simples' || (tipo === 'escada' && k === 'largura')
    const v = emMetros(Number(daColuna ? item[k as 'largura' | 'altura'] : ex[k]) || 0, EH_FUNDURA(tipo, k) ? 10 : Infinity)
    if (v <= 0 && k !== 'comp_extensao') return null
    d[k] = v
  }
  const lado = ex.extensao_lado === 'esquerda' ? 'esquerda' : 'direita'
  const colunas: Record<string, string | undefined> = {
    esquerda: item.acabamento_esquerda, direita: item.acabamento_direita, frente: item.acabamento_frente, fundo: item.acabamento_fundo,
  }
  const saia: Record<string, number> = {}, frontao: Record<string, number> = {}
  for (const l of lateraisDe(tipo, lado)) {
    const teto = tipo === 'escada' ? 12 : 1.5
    const hs = emMetros(Number(ex[`altura_saia_${l}`]) || 0, teto), hf = emMetros(Number(ex[`altura_frontao_${l}`]) || 0, 1.5)
    const acab = l in colunas ? colunas[l] : (ex[`acabamento_${l}`] as string | undefined)
    if (ex[`saia_${l}`] && hs > 0) saia[l] = hs
    if (acab === 'frontao' && hf > 0) frontao[l] = hf
  }
  const lav = tipo.startsWith('lav')
  const p: Peca3D = {
    tipo, d, saia, frontao, lado, fundo: !!ex.tem_fundo, altura: lav ? 0.85 : 0.9,
    cuba: !temCuba(tipo) ? 'nao' : ex.cuba_pedra ? 'pedra' : 'inox',
    qtdCubas: Math.min(4, Math.max(1, Number(ex.qtd_cuba_pedra) || 1)),
    posCuba: 0, cooktop: false, posCooktop: 0,
  }
  // Cuba e cooktop não têm posição salva no orçamento: começam no meio (lavatório) ou a 1/3 (pia).
  const { largura } = tampoPrincipal(p)
  p.posCuba = largura * (lav ? 0.5 : 0.33)
  p.posCooktop = largura * 0.78
  return p
}

/** Trecho reto onde cabem cuba e cooktop. */
export function tampoPrincipal(p: Peca3D): { largura: number; profundidade: number } {
  const d = p.d
  if (p.tipo === 'pia_l') return { largura: d.seg1_comprimento - d.seg2_profundidade, profundidade: d.seg1_profundidade }
  if (p.tipo === 'pia_u') return { largura: d.seg2_comprimento, profundidade: d.seg2_profundidade }
  if (p.tipo === 'lavatorio_extensao') return { largura: d.comp_tampo, profundidade: d.profundidade }
  if (p.tipo === 'bancada_simples') return { largura: d.largura, profundidade: d.altura }
  return { largura: d.largura || d.comprimento, profundidade: d.profundidade || d.largura }
}

export const LARGURA_COOKTOP = 0.58
export function larguraCubas(p: Peca3D): number {
  if (p.cuba === 'nao') return 0
  if (p.cuba === 'dupla') return 0.82
  const uma = p.tipo.startsWith('lav') ? 0.44 : 0.5
  return p.cuba === 'pedra' ? p.qtdCubas * uma + (p.qtdCubas - 1) * 0.06 : uma
}
export function cabeCuba(p: Peca3D): boolean {
  const t = tampoPrincipal(p)
  return temCuba(p.tipo) && p.cuba !== 'nao' && t.largura >= larguraCubas(p) + 0.18 && t.profundidade >= 0.33
}
export function cabeCooktop(p: Peca3D): boolean {
  const t = tampoPrincipal(p)
  return temMovel(p.tipo) && p.cooktop && t.largura >= LARGURA_COOKTOP + 0.1 && t.profundidade >= 0.35
}
export const limitesCentro = (p: Peca3D, tamanho: number, folga: number): [number, number] => {
  const L = tampoPrincipal(p).largura, m = tamanho / 2 + folga
  return L >= 2 * m ? [m, L - m] : [L / 2, L / 2]
}

/** Área base e comprimento de cada lateral, igual a calcArea(). */
export function geometria(p: Peca3D): { base: number; c: Record<string, number> } {
  const d = p.d
  switch (p.tipo) {
    case 'pia_l':
      return {
        base: d.seg1_comprimento * d.seg1_profundidade + d.seg2_comprimento * d.seg2_profundidade,
        c: { esquerda: d.seg1_profundidade, direita: d.seg2_profundidade, frente_seg1: d.seg1_comprimento, frente_seg2: d.seg2_comprimento, fundo: d.seg1_comprimento, fundo_seg2: d.seg2_comprimento },
      }
    case 'pia_u':
      return {
        base: d.seg1_comprimento * d.seg1_profundidade + d.seg2_comprimento * d.seg2_profundidade + d.seg3_comprimento * d.seg3_profundidade,
        c: { esquerda: d.seg1_profundidade, direita: d.seg3_profundidade, frente_seg1: d.seg1_comprimento, frente_seg2: d.seg2_comprimento, frente_seg3: d.seg3_comprimento, fundo: d.seg2_comprimento },
      }
    case 'nicho':
      return {
        base: 2 * d.profundidade * d.altura + 2 * d.largura * d.profundidade + (p.fundo ? d.largura * d.altura : 0),
        c: { esquerda: d.altura, direita: d.altura, superior: d.largura, inferior: d.largura },
      }
    case 'escada': {
      const lp = d.largura_piso / 100, ae = d.altura_espelho / 100, n = d.num_degraus
      return { base: d.largura * (lp + ae) * n, c: { esquerda: n * lp, direita: n * lp } }
    }
    default: {
      const [w, prof] = medidasRetas(p)
      return { base: w * prof, c: { frente: w, fundo: w, esquerda: prof, direita: prof } }
    }
  }
}

export function medidasRetas(p: Peca3D): [number, number] {
  const d = p.d
  if (p.tipo === 'lavatorio_extensao') return [d.comp_tampo + d.comp_extensao, d.profundidade]
  if (p.tipo === 'soleira') return [d.comprimento, d.largura]
  if (p.tipo === 'bancada_simples') return [d.largura, d.altura]
  return [d.largura || d.comprimento, d.profundidade]
}

export interface Metragem { base: number; saia: number; frontao: number; total: number }
export function metragem(p: Peca3D): Metragem {
  const { base, c } = geometria(p)
  const soma = (m: Record<string, number>) => Object.entries(m).reduce((s, [l, h]) => s + (c[l] || 0) * h, 0)
  const saia = soma(p.saia), frontao = soma(p.frontao)
  return { base, saia, frontao, total: base + saia + frontao }
}

const n2 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const m2 = (v: number) => `${n2(v)} m²`
export function resumoMedidas(p: Peca3D): string {
  const d = p.d
  if (p.tipo === 'pia_l') return `${n2(d.seg1_comprimento)} × ${n2(d.seg1_profundidade)} m + ${n2(d.seg2_comprimento)} × ${n2(d.seg2_profundidade)} m`
  if (p.tipo === 'pia_u') return [1, 2, 3].map(i => `${n2(d[`seg${i}_comprimento`])} × ${n2(d[`seg${i}_profundidade`])}`).join(' + ') + ' m'
  if (p.tipo === 'nicho') return `${n2(d.largura)} × ${n2(d.altura)} × ${n2(d.profundidade)} m`
  if (p.tipo === 'escada') return `${d.num_degraus} ${d.num_degraus > 1 ? 'degraus' : 'degrau'} de ${n2(d.largura)} m`
  const [a, b] = medidasRetas(p)
  return `${n2(a)} × ${n2(b)} m`
}
