'use client'

// "Ver em 3D": mostra as peças do orçamento em 3D para o cliente. É só uma
// simulação — trocar pedra ou medida aqui NÃO altera o orçamento salvo.
// Carregado sob demanda (next/dynamic), então o Three.js não pesa no resto do app.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { NumInput } from '@/components/ui/NumInput'
import type { OrcamentoItem } from '@/lib/types'
import {
  cabeCooktop, cabeCuba, DIMENSOES, larguraCubas, LARGURA_COOKTOP, lateraisDe, limitesCentro, m2, metragem, NOME_LATERAL, NOME_PECA,
  pecaDoItem, resumoMedidas, temCuba, temMovel, type Cuba, type Peca3D,
} from '@/lib/projeto3d/pecas'
import { PEDRA_NEUTRA, PEDRAS, pedraPorNome, pintarPedra } from '@/lib/projeto3d/pedras'
import type { Cena3D, FotoPedra, Vista } from '@/lib/projeto3d/cena'
import css from './Projeto3D.module.css'

interface Props {
  itens: OrcamentoItem[]
  titulo: string
  /** item que abre primeiro; sem isso, abre a primeira pia/bancada */
  itemInicial?: string
  onClose: () => void
}

function Amostra({ canvas }: { canvas: HTMLCanvasElement | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!ref.current || !canvas) return
    ref.current.width = canvas.width
    ref.current.height = canvas.height
    ref.current.getContext('2d')?.drawImage(canvas, 0, 0)
  }, [canvas])
  return <canvas ref={ref} aria-hidden />
}

function Medida({ rotulo, valor, min, max, un, passo = 1, onChange }: {
  rotulo: string; valor: number; min: number; max: number; un: string; passo?: number; onChange: (v: number) => void
}) {
  const v = Math.round(valor * 10) / 10
  const muda = (n: number) => { if (n >= min && n <= max) onChange(n) }
  return (
    <div className={css.campo}>
      <span>{rotulo}</span>
      <div className={css.numero}><NumInput aria-label={rotulo} value={v} onChange={muda} /><span>{un}</span></div>
      <input type="range" aria-label={`${rotulo}, ajuste`} min={min} max={max} step={passo} value={v} onChange={e => muda(Number(e.target.value))} />
    </div>
  )
}

const alturaDe = (m: Record<string, number>, padrao: number) => Object.values(m)[0] ?? padrao

export default function Projeto3D({ itens, titulo, itemInicial, onClose }: Props) {
  const originais = useMemo(() => itens.flatMap((item, i) => {
    const peca = pecaDoItem(item)
    return peca ? [{ chave: item.id || String(i), item, peca }] : []
  }), [itens])

  const [sel, setSel] = useState(() => (originais.find(o => o.chave === itemInicial) || originais.find(o => temMovel(o.peca.tipo)) || originais[0])?.chave)
  const [alteradas, setAlteradas] = useState<Record<string, Peca3D>>({})
  const [trocas, setTrocas] = useState<Record<string, string>>({})
  const [materiais, setMateriais] = useState<Record<string, string>>({})
  const [foto, setFoto] = useState<FotoPedra | null>(null)
  const [vista, setVista] = useState<Vista>('3d')
  const [cotas, setCotas] = useState(true)
  const [armario, setArmario] = useState(true)
  const [ambiente, setAmbiente] = useState(true)
  const [cliente, setCliente] = useState(false)
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'erro'>('carregando')
  const [erroFoto, setErroFoto] = useState('')

  const palco = useRef<HTMLDivElement>(null)
  const rotulos = useRef<HTMLDivElement>(null)
  const rodape = useRef<HTMLDivElement>(null)
  const cena = useRef<Cena3D | null>(null)
  const quadroAnterior = useRef('')

  const atual = originais.find(o => o.chave === sel) || originais[0]
  const peca = atual ? alteradas[atual.chave] || atual.peca : null
  const nomePedra = useCallback((item: OrcamentoItem & { material_id?: string | null }) =>
    (item.material_id && materiais[item.material_id]) || item.descricao, [materiais])
  const simulada = atual ? pedraPorNome(nomePedra(atual.item)) || pedraPorNome(atual.item.descricao) : null
  const troca = atual ? trocas[atual.chave] : undefined
  const pedra = troca || simulada?.id || PEDRA_NEUTRA.id
  const semImagem = !troca && !simulada

  // Nome da pedra pelo cadastro (a descrição do item pode ser só "Bancada").
  useEffect(() => {
    const ids = [...new Set(itens.map(i => (i as OrcamentoItem & { material_id?: string | null }).material_id).filter(Boolean))] as string[]
    if (!ids.length) return
    let vivo = true
    supabase.from('materiais').select('id, nome').in('id', ids).then(({ data }) => {
      if (vivo && data) setMateriais(Object.fromEntries(data.map(m => [m.id, m.nome])))
    })
    return () => { vivo = false }
  }, [itens])

  useEffect(() => {
    let vivo = true
    const p = palco.current, r = rotulos.current
    import('@/lib/projeto3d/cena').then(({ criarCena }) => {
      if (!vivo || !p || !r) return
      cena.current = criarCena(p, r, () => rodape.current?.offsetHeight || 0)
      setEstado('pronto')
    }).catch(e => { console.error('Projeto 3D', e); if (vivo) setEstado('erro') })
    return () => { vivo = false; cena.current?.destruir(); cena.current = null }
  }, [])

  useEffect(() => {
    if (estado !== 'pronto' || !peca || !atual) return
    // Só recentraliza a câmera quando muda o tamanho, a peça ou a vista; trocar a
    // pedra mantém o ângulo que o cliente está olhando.
    const quadro = JSON.stringify([atual.chave, peca.d, vista, armario, ambiente])
    cena.current?.mostrar(peca, { pedra, foto, armario, ambiente, cotas, vista }, quadro !== quadroAnterior.current)
    quadroAnterior.current = quadro
  }, [estado, peca, atual, pedra, foto, armario, ambiente, cotas, vista])

  useEffect(() => { cena.current?.enquadrar() }, [cliente])

  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = antes }
  }, [])
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (cliente) setCliente(false); else onClose() } }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [cliente, onClose])

  const amostras = useMemo(() => PEDRAS.map(p => ({ id: p.id, nome: p.nome, canvas: pintarPedra(p, 300, 120, 5) })), [])
  const amostraFoto = useMemo(() => {
    if (!foto) return null
    const c = document.createElement('canvas'), f = foto.canvas, s = Math.max(300 / f.width, 120 / f.height)
    c.width = 300; c.height = 120
    c.getContext('2d')?.drawImage(f, (300 - f.width * s) / 2, (120 - f.height * s) / 2, f.width * s, f.height * s)
    return c
  }, [foto])

  if (!atual || !peca) return null
  const chave = atual.chave
  const muda = (m: Partial<Peca3D>) => setAlteradas(a => ({ ...a, [chave]: { ...peca, ...m } }))
  const escolhePedra = (id: string) => setTrocas(t => ({ ...t, [chave]: id }))
  const mudaDim = (k: string, v: number) => {
    const n: Peca3D = { ...peca, d: { ...peca.d, [k]: v } }
    // mantém cuba e cooktop dentro do tampo quando ele encolhe
    const cu = limitesCentro(n, larguraCubas(n), 0.09), co = limitesCentro(n, LARGURA_COOKTOP, 0.04)
    n.posCuba = Math.min(cu[1], Math.max(cu[0], n.posCuba))
    n.posCooktop = Math.min(co[1], Math.max(co[0], n.posCooktop))
    setAlteradas(a => ({ ...a, [chave]: n }))
  }
  const mudaCuba = (cuba: Cuba) => {
    const n = { ...peca, cuba }, l = limitesCentro(n, larguraCubas(n), 0.09)
    muda({ cuba, posCuba: Math.min(l[1], Math.max(l[0], peca.posCuba)) })
  }
  const lateral = (g: 'saia' | 'frontao', l: string, liga: boolean, padrao: number) => {
    const n = { ...peca[g] }
    if (liga) n[l] = atual.peca[g][l] || alturaDe(peca[g], padrao); else delete n[l]
    muda({ [g]: n })
  }
  const alturas = (g: 'saia' | 'frontao', v: number) => muda({ [g]: Object.fromEntries(Object.keys(peca[g]).map(l => [l, v])) })

  const laterais = lateraisDe(peca.tipo, peca.lado), movel = temMovel(peca.tipo)
  const area = metragem(peca), mudou = !!alteradas[chave] && JSON.stringify([peca.d, peca.saia, peca.frontao]) !== JSON.stringify([atual.peca.d, atual.peca.saia, atual.peca.frontao])
  const salva = Number(atual.item.area) || 0
  const total = mudou || !salva ? area.total : salva
  // Orçamentos antigos foram calculados sem saia/frontão: vale o total salvo, sem detalhar.
  const detalha = Math.abs(total - area.total) < 0.01
  const limCuba = limitesCentro(peca, larguraCubas(peca), 0.09), limCook = limitesCentro(peca, LARGURA_COOKTOP, 0.04)
  const encosta = cabeCuba(peca) && cabeCooktop(peca) && Math.abs(peca.posCuba - peca.posCooktop) < (larguraCubas(peca) + LARGURA_COOKTOP) / 2 + 0.05
  const naoCabe = (temCuba(peca.tipo) && peca.cuba !== 'nao' && !cabeCuba(peca)) || (peca.cooktop && !cabeCooktop(peca))
  const nomeVisivel = pedra === 'foto' ? 'Foto da chapa' : troca ? PEDRAS.find(p => p.id === troca)?.nome : simulada?.nome || nomePedra(atual.item)
  const maxSaia = peca.tipo === 'escada' ? 1200 : 85
  const pedras = [...amostras, ...(amostraFoto ? [{ id: 'foto', nome: 'Foto da chapa', canvas: amostraFoto }] : [])]

  async function enviaFoto(arquivo?: File) {
    if (!arquivo) return
    const url = URL.createObjectURL(arquivo)
    try {
      const im = new Image()
      im.src = url
      await im.decode()
      const k = Math.min(1, 2048 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k))
      c.getContext('2d')?.drawImage(im, 0, 0, c.width, c.height)
      setFoto({ canvas: c, larguraM: foto?.larguraM || 1 })
      setErroFoto('')
      escolhePedra('foto')
    } catch { setErroFoto('Não consegui abrir essa foto. Tente em JPG ou PNG.') } finally { URL.revokeObjectURL(url) }
  }

  return (
    <div className={`${css.tela} ${cliente ? css.cliente : ''}`} role="dialog" aria-modal="true" aria-label="Projeto em 3D">
      <div className={css.topo}>
        <h2>{titulo}</h2>
        <button type="button" className={css.dourado} onClick={() => setCliente(true)}>Modo cliente</button>
        <button type="button" onClick={onClose}>Fechar</button>
      </div>
      <div className={css.corpo}>
        <div className={css.palco} ref={palco}>
          {estado !== 'pronto' && <div className={css.aviso}>{estado === 'erro' ? 'Este aparelho não conseguiu abrir o 3D. Tente pelo Chrome ou Safari atualizado.' : 'Carregando o 3D…'}</div>}
          <div className={css.vistas}>
            {([['3d', 'Em 3D'], ['frente', 'Frente'], ['cima', 'De cima']] as [Vista, string][]).map(([v, t]) => (
              <button key={v} type="button" aria-pressed={vista === v} onClick={() => { if (vista === v) cena.current?.enquadrar(); setVista(v) }}>{t}</button>
            ))}
            <button type="button" aria-pressed={cotas} onClick={() => setCotas(!cotas)}>Medidas</button>
            {cliente && <button type="button" className={css.sair} onClick={() => setCliente(false)}>Sair</button>}
          </div>
          <div className={css.rotulos} ref={rotulos} />
          <div className={css.rodape} ref={rodape}>
            <b>{nomeVisivel}</b><span>{NOME_PECA[peca.tipo]} · {resumoMedidas(peca)} · {m2(total)} de pedra</span>
            {cliente && (
              <div className={css.trocas}>
                {pedras.map(p => <button key={p.id} type="button" aria-pressed={p.id === pedra} onClick={() => escolhePedra(p.id)}><Amostra canvas={p.canvas} />{p.nome}</button>)}
              </div>
            )}
            <small>Imagem ilustrativa. Pedra natural varia de cor e desenho de uma chapa para outra.</small>
          </div>
        </div>

        <div className={css.painel}>
          <div className={css.bloco}>
            <h3>Peças do orçamento</h3>
            {originais.map(o => (
              <button key={o.chave} type="button" className={css.peca} aria-pressed={o.chave === chave} onClick={() => setSel(o.chave)}>
                {o.item.descricao}<small>{o.item.ambiente ? `${o.item.ambiente} · ` : ''}{NOME_PECA[o.peca.tipo]} · {resumoMedidas(o.peca)}{o.item.quantidade > 1 ? ` · ${o.item.quantidade} iguais` : ''}</small>
              </button>
            ))}
            <p className={css.dica}>Aqui é só simulação: o que você mudar não altera o orçamento.</p>
          </div>

          <div className={css.bloco}>
            <h3>Pedra</h3>
            {semImagem && <p className={css.alerta} style={{ margin: '0 0 10px' }}>“{nomePedra(atual.item)}” ainda não tem imagem, por isso aparece em cor neutra. Escolha a mais parecida ou envie uma foto da chapa.</p>}
            <div className={css.pedras}>
              {pedras.map(p => <button key={p.id} type="button" aria-pressed={p.id === pedra} onClick={() => escolhePedra(p.id)}><Amostra canvas={p.canvas} />{p.nome}</button>)}
            </div>
            <label className={css.envio}>Testar com foto da sua chapa
              <input type="file" accept="image/*" onChange={e => { enviaFoto(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            {erroFoto && <p className={css.alerta}>{erroFoto}</p>}
            {pedra === 'foto' && foto && <Medida rotulo="Largura real que a foto mostra" valor={foto.larguraM * 100} min={20} max={320} un="cm" onChange={v => setFoto({ ...foto, larguraM: v / 100 })} />}
            <p className={css.dica}>As pedras acima são simuladas no computador, ainda sem foto real.</p>
          </div>

          <div className={css.bloco}>
            <h3>Medidas</h3>
            {Object.entries(DIMENSOES[peca.tipo]).map(([k, D]) => {
              const f = D.un === 'm' ? 100 : 1
              return <Medida key={chave + k} rotulo={D.rotulo} valor={peca.d[k] * f} min={D.min * f} max={Math.max(D.max, atual.peca.d[k]) * f} un={D.un === '' ? 'un' : 'cm'} onChange={v => mudaDim(k, D.un === '' ? Math.round(v) : v / f)} />
            })}
            {movel && <Medida key={`${chave}altura`} rotulo="Altura do piso ao tampo" valor={peca.altura * 100} min={60} max={120} un="cm" onChange={v => muda({ altura: v / 100 })} />}
          </div>

          <div className={css.bloco}>
            <h3>Saia</h3>
            <div className={css.marcas}>
              {laterais.map(l => <label key={l}><input type="checkbox" checked={l in peca.saia} onChange={e => lateral('saia', l, e.target.checked, peca.tipo === 'escada' ? 0.1 : 0.04)} />{NOME_LATERAL[l]}</label>)}
            </div>
            {Object.keys(peca.saia).length > 0 && <Medida rotulo="Altura da saia" valor={alturaDe(peca.saia, 0.04) * 100} min={2} max={maxSaia} un="cm" onChange={v => alturas('saia', v / 100)} />}
          </div>

          {peca.tipo !== 'nicho' && (
            <div className={css.bloco}>
              <h3>Frontão</h3>
              <div className={css.marcas}>
                {laterais.map(l => <label key={l}><input type="checkbox" checked={l in peca.frontao} onChange={e => lateral('frontao', l, e.target.checked, 0.1)} />{NOME_LATERAL[l]}</label>)}
              </div>
              {Object.keys(peca.frontao).length > 0 && <Medida rotulo="Altura do frontão" valor={alturaDe(peca.frontao, 0.1) * 100} min={2} max={150} un="cm" onChange={v => alturas('frontao', v / 100)} />}
            </div>
          )}

          {movel && (
            <div className={css.bloco}>
              <h3>Cuba e cooktop</h3>
              {temCuba(peca.tipo) && (
                <select className={css.selecao} aria-label="Tipo de cuba" value={peca.cuba} onChange={e => mudaCuba(e.target.value as Cuba)}>
                  <option value="inox">Cuba inox</option>
                  {peca.tipo.startsWith('pia') && <option value="dupla">Cuba inox dupla</option>}
                  <option value="pedra">Cuba esculpida na pedra</option>
                  <option value="nao">Sem cuba</option>
                </select>
              )}
              {cabeCuba(peca) && <Medida key={`${chave}cuba`} rotulo="Centro da cuba, a partir da esquerda" valor={peca.posCuba * 100} min={Math.ceil(limCuba[0] * 100)} max={Math.floor(limCuba[1] * 100)} un="cm" onChange={v => muda({ posCuba: v / 100 })} />}
              <div className={css.marcas}><label><input type="checkbox" checked={peca.cooktop} onChange={e => muda({ cooktop: e.target.checked, posCooktop: Math.min(limCook[1], Math.max(limCook[0], peca.posCooktop)) })} />Cooktop</label></div>
              {cabeCooktop(peca) && <Medida key={`${chave}cook`} rotulo="Centro do cooktop, a partir da esquerda" valor={peca.posCooktop * 100} min={Math.ceil(limCook[0] * 100)} max={Math.floor(limCook[1] * 100)} un="cm" onChange={v => muda({ posCooktop: v / 100 })} />}
              {naoCabe && <p className={css.alerta}>A cuba ou o cooktop não cabe nessa medida, por isso não aparece no desenho.</p>}
              {!naoCabe && encosta && <p className={css.alerta}>A cuba e o cooktop estão se encostando. Afaste um do outro.</p>}
              <p className={css.dica}>A posição não vem do orçamento. Ajuste conforme a medição.</p>
            </div>
          )}

          <div className={css.bloco}>
            <h3>Ambiente</h3>
            <div className={css.marcas}>
              {movel && <label><input type="checkbox" checked={armario} onChange={e => setArmario(e.target.checked)} />Armário</label>}
              <label><input type="checkbox" checked={ambiente} onChange={e => setAmbiente(e.target.checked)} />Parede e piso</label>
            </div>
          </div>

          <div className={css.bloco}>
            <h3>Metragem</h3>
            <dl className={css.total}>
              {detalha && <><dt>{peca.tipo === 'pia_l' ? 'Tampos (2)' : peca.tipo === 'pia_u' ? 'Tampos (3)' : movel ? 'Tampo' : peca.tipo === 'escada' ? 'Pisos e espelhos' : 'Peça'}</dt><dd>{m2(area.base)}</dd></>}
              {detalha && area.saia > 0 && <><dt>Saia</dt><dd>{m2(area.saia)}</dd></>}
              {detalha && area.frontao > 0 && <><dt>Frontão</dt><dd>{m2(area.frontao)}</dd></>}
              <dt className={css.soma}>Total</dt><dd className={css.soma}>{m2(total)}</dd>
            </dl>
            {mudou && <p className={css.dica}>Simulação. No orçamento, esta peça tem {m2(salva || metragem(atual.peca).total)}.</p>}
            {alteradas[chave] && <button type="button" className={css.voltar} onClick={() => setAlteradas(a => { const n = { ...a }; delete n[chave]; return n })}>Voltar às medidas do orçamento</button>}
          </div>
        </div>
      </div>
    </div>
  )
}
