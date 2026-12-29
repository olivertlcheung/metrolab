import { useEffect, useRef, useState } from 'react'
import {
  MousePointer2, Hand, CircleDot, Undo2, Redo2, ZoomIn, ZoomOut,
  Maximize2, Magnet, Layers3, FolderOpen, Save, ChevronDown, Plus,
  Minus, Activity, Route, Map, SlidersHorizontal, Trash2, Download
} from 'lucide-react'

type Tool = 'select' | 'pan'
type Station = { id: string; x: number; y: number; name: string }
type RailwayLine = { id: string; name: string; color: string; stations: string[]; infrastructure?: 'underground' | 'ground' | 'elevated' }
type Project = { name: string; stations: Station[]; lines: RailwayLine[] }
type Point = { x: number; y: number }

const STORAGE_KEY = 'metrolab-project-v1'
const defaultProject: Project = { name: 'Untitled Network', stations: [], lines: [] }
const palette = ['#E53935','#D81B60','#8E24AA','#5E35B1','#3949AB','#1E88E5','#039BE5','#00ACC1','#00897B','#43A047','#7CB342','#C0CA33','#FDD835','#FFB300','#FB8C00','#F4511E','#6D4C41','#757575','#546E7A','#111111']

const tools: { id: Tool; label: string; shortcut: string; icon: typeof MousePointer2 }[] = [
  { id: 'select', label: 'Select / Create', shortcut: 'V', icon: MousePointer2 },
  { id: 'pan', label: 'Pan canvas', shortcut: 'H', icon: Hand },
]

export default function App() {
  const [activeTool, setActiveTool] = useState<Tool>('select')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [activeLineId, setActiveLineId] = useState<string | null>(null)
  const [pantoneCode, setPantoneCode] = useState('')
  const [zoom, setZoom] = useState(1)
  const [snap, setSnap] = useState(true)
  const [project, setProject] = useState<Project>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') || defaultProject }
    catch { return defaultProject }
  })
  const [selectedStation, setSelectedStation] = useState<string | null>(null)
  const [selectedLine, setSelectedLine] = useState<string | null>(null)
  const [lineStart, setLineStart] = useState<string | null>(null)
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 })
  const [dragging, setDragging] = useState<{ id: string; pointer: Point } | null>(null)
  const [panning, setPanning] = useState<{ pointer: Point; origin: Point } | null>(null)
  const [cursor, setCursor] = useState<Point>({ x: 0, y: 0 })
  const viewportRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(project)) }, [project])
  useEffect(() => { if (!project.lines.some(l => l.id === activeLineId)) setActiveLineId(project.lines[0]?.id ?? null) }, [project.lines, activeLineId])
  useEffect(() => { const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') { setLineStart(null) } if ((e.key === 'Backspace' || e.key === 'Delete') && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement).isContentEditable)) { e.preventDefault(); deleteSelection() } }; window.addEventListener('keydown', onKeyDown); return () => window.removeEventListener('keydown', onKeyDown) }, [selectedStation, selectedLine, project])

  const worldPoint = (clientX: number, clientY: number): Point => {
    const rect = viewportRef.current!.getBoundingClientRect()
    return { x: (clientX - rect.left - pan.x) / zoom, y: (clientY - rect.top - pan.y) / zoom }
  }
  const snapPoint = (p: Point): Point => snap
    ? { x: Math.round(p.x / 20) * 20, y: Math.round(p.y / 20) * 20 } : p

  const addStation = (p: Point) => {
    const point = snapPoint(p)
    const station: Station = { id: crypto.randomUUID(), x: point.x, y: point.y, name: `Station ${project.stations.length + 1}` }
    let targetLineId = activeLineId
    let nextLines = project.lines
    if (!targetLineId || !project.lines.some(l => l.id === targetLineId)) {
      const created: RailwayLine = { id: crypto.randomUUID(), name: `Line ${project.lines.length + 1}`, color: palette[project.lines.length % palette.length], stations: [] }
      targetLineId = created.id
      nextLines = [...nextLines, created]
      setActiveLineId(created.id)
    }
    nextLines = nextLines.map(l => l.id === targetLineId ? { ...l, stations: [...l.stations, station.id] } : l)
    setProject(v => ({ ...v, stations: [...v.stations, station], lines: nextLines }))
    setSelectedStation(station.id); setSelectedLine(targetLineId)
  }

  const handleStationClick = (id: string) => {
    const active = project.lines.find(l => l.id === activeLineId)
    if (active && !active.stations.includes(id)) {
      updateLine(active.id, { stations: [...active.stations, id] })
      setSelectedStation(id); setSelectedLine(active.id)
      return
    }
    setSelectedStation(id); setSelectedLine(null)
  }

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === 'pan' || e.button === 1) {
      setPanning({ pointer: { x: e.clientX, y: e.clientY }, origin: pan }); e.currentTarget.setPointerCapture(e.pointerId)
    } else if ((e.target === e.currentTarget || e.target instanceof SVGSVGElement) && activeTool === 'select') {
      addStation(worldPoint(e.clientX, e.clientY))
    }
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = worldPoint(e.clientX, e.clientY); setCursor(p)
    if (dragging) {
      const pos = snapPoint(p)
      setProject(v => ({ ...v, stations: v.stations.map(s => s.id === dragging.id ? { ...s, x: pos.x, y: pos.y } : s) }))
    }
    if (panning) setPan({ x: panning.origin.x + e.clientX - panning.pointer.x, y: panning.origin.y + e.clientY - panning.pointer.y })
  }
  const finishPointer = () => { setDragging(null); setPanning(null) }

  const updateStation = (id: string, patch: Partial<Station>) =>
    setProject(v => ({ ...v, stations: v.stations.map(s => s.id === id ? { ...s, ...patch } : s) }))
  const updateLine = (id: string, patch: Partial<RailwayLine>) =>
    setProject(v => ({ ...v, lines: v.lines.map(l => l.id === id ? { ...l, ...patch } : l) }))
  const deleteSelection = () => {
    if (selectedStation) {
      setProject(v => ({ ...v, stations: v.stations.filter(s => s.id !== selectedStation), lines: v.lines.map(l => ({ ...l, stations: l.stations.filter(id => id !== selectedStation) })) }))
      setSelectedStation(null); setSelectedLine(null)
    } else if (selectedLine) {
      setProject(v => ({ ...v, lines: v.lines.filter(l => l.id !== selectedLine) })); setSelectedLine(null)
    }
  }
  const exportSvg = () => {
    const source = svgRef.current
    if (!source) return
    const bounds = source.getBoundingClientRect()
    const width = Math.max(1, Math.round(bounds.width))
    const height = Math.max(1, Math.round(bounds.height))
    const clone = source.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(width))
    clone.setAttribute('height', String(height))
    clone.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
    const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    background.setAttribute('width', '100%')
    background.setAttribute('height', '100%')
    background.setAttribute('fill', '#ffffff')
    clone.insertBefore(background, clone.firstChild)
    // Keep the exported map legible on its white background.
    clone.querySelectorAll('text').forEach(node => {
      node.setAttribute('fill', '#20262d')
      node.setAttribute('stroke', '#ffffff')
    })
    clone.querySelectorAll('path[stroke="#f1f3f5"]').forEach(node => {
      node.setAttribute('stroke', '#aeb6be')
    })
    const sourceText = new XMLSerializer().serializeToString(clone)
    const blob = new Blob([sourceText], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'metrolab-network.svg'
    link.click()
    URL.revokeObjectURL(url)
  }
  const exportProject = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob); const a = document.createElement('a')
    a.href = url; a.download = 'metrolab-network.json'; a.click(); URL.revokeObjectURL(url)
  }
  const importProject = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result)) as Project
        if (!Array.isArray(data.stations) || !Array.isArray(data.lines)) throw new Error('Invalid project')
        setProject(data); setSelectedStation(null); setSelectedLine(null); setLineStart(null); setPan({ x: 0, y: 0 }); setZoom(1)
      } catch { alert('无法读取此项目文件。请确认它是 MetroLab JSON 文件。') }
    }
    reader.readAsText(file)
  }

  const station = project.stations.find(s => s.id === selectedStation)
  const line = project.lines.find(l => l.id === selectedLine)
  const getStation = (id: string) => project.stations.find(s => s.id === id)
  const fitCanvas = () => {
    if (!project.stations.length || !viewportRef.current) { setPan({ x: 0, y: 0 }); setZoom(1); return }
    const xs = project.stations.map(s => s.x), ys = project.stations.map(s => s.y)
    const w = Math.max(...xs) - Math.min(...xs) + 180, h = Math.max(...ys) - Math.min(...ys) + 180
    const z = Math.min(1.5, (viewportRef.current.clientWidth - 100) / w, (viewportRef.current.clientHeight - 100) / h)
    setZoom(Math.max(.25, z)); setPan({ x: viewportRef.current.clientWidth / 2 - ((Math.min(...xs) + Math.max(...xs)) / 2) * z, y: viewportRef.current.clientHeight / 2 - ((Math.min(...ys) + Math.max(...ys)) / 2) * z })
  }

  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Route size={19} strokeWidth={2.4} /></div><span>METRO<span className="brand-light">LAB</span></span><span className="version">STUDIO</span></div>
        <div className="project-name">{project.name} <span className="saved-dot" title="Auto-saved locally" /></div>
        <div className="top-actions">
          <button className="icon-button" title="Import project" onClick={() => fileRef.current?.click()}><FolderOpen size={16} /></button>
          <button className="icon-button" title="Export project JSON" onClick={exportProject}><Save size={16} /></button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => importProject(e.target.files?.[0])} />
          <span className="top-divider" />
          <button className="text-button" onClick={exportSvg}>Export SVG</button>
          <button className="text-button" onClick={fitCanvas}>Fit view</button>
          <button className="publish-button" onClick={() => { if (confirm('创建新项目？当前项目已自动保存在本机。')) { setProject(defaultProject); setSelectedStation(null); setSelectedLine(null); setLineStart(null); setPan({ x: 0, y: 0 }); setZoom(1) } }}><Plus size={15} /> New project</button>
        </div>
      </header>
      <section className="workspace">
        <aside className="tool-rail">
          <div className="rail-label">TOOLS</div>
          {tools.map(({ id, label, shortcut, icon: Icon }) => <button key={id} className={`tool-button ${activeTool === id ? 'active' : ''}`} onClick={() => { setActiveTool(id); setLineStart(null) }} title={`${label} (${shortcut})`}><Icon size={19} /><span>{label}</span><kbd>{shortcut}</kbd></button>)}
          <div className="rail-separator" />
          <button className="tool-button" onClick={deleteSelection} title="Delete selected object"><Trash2 size={18} /><span>Delete</span><kbd>⌫</kbd></button>
          <div className="rail-bottom">
            <button className={`tool-button compact ${snap ? 'active-soft' : ''}`} onClick={() => setSnap(!snap)} title="Toggle snapping"><Magnet size={18} /><span>Snap to grid</span></button>
            <button className="tool-button compact" onClick={exportProject}><Download size={18} /><span>Export JSON</span></button>
          </div>
        </aside>
        <aside className={`line-drawer ${drawerOpen ? 'open' : 'closed'}`}>
          <button className="drawer-toggle" onClick={() => setDrawerOpen(v => !v)} title="Toggle railway lines">{drawerOpen ? '收起' : '线路'} <ChevronDown size={13}/></button>
          {drawerOpen && <div className="drawer-content">
            <div className="drawer-title">RAILWAY LINES</div>
            <button className="drawer-create" onClick={() => { const item: RailwayLine = { id: crypto.randomUUID(), name: `Line ${project.lines.length + 1}`, color: palette[project.lines.length % palette.length], stations: [] }; setProject(v => ({...v,lines:[...v.lines,item]})); setSelectedLine(item.id); setSelectedStation(null); setActiveLineId(item.id); setActiveTool('select') }}><Plus size={14}/> New line</button>
            <div className="drawer-line-list">{project.lines.map(item => <div key={item.id} className={`drawer-line ${activeLineId === item.id ? 'chosen' : ''}`}><button className="drawer-line-select" onClick={() => { setSelectedLine(item.id); setSelectedStation(null); setActiveLineId(item.id); setActiveTool('select') }}><span className="drawer-swatch" style={{background:item.color}}/><span>{item.name}</span><small>{item.stations.length}</small></button></div>)}</div>
            {line && <div className="drawer-color-editor">
              <label className="field-label">LINE COLOR · {line.name}</label>
              <div className="recommended-colors">{palette.map(c => <button key={c} className={line.color.toLowerCase() === c.toLowerCase() ? 'chosen' : ''} style={{background:c}} title={c} onClick={() => updateLine(line.id,{color:c})}/>)}</div>
              <label className="field-label">Custom color · HEX / RGB</label>
              <div className="custom-color-row"><input type="color" value={line.color} onChange={e => updateLine(line.id,{color:e.target.value})}/><input value={line.color} aria-label="Hex color" onChange={e => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && updateLine(line.id,{color:e.target.value})}/></div>
              <div className="rgb-controls">{[0,1,2].map((channel) => <label key={channel}>{['R','G','B'][channel]}<input type="number" min="0" max="255" value={parseInt(line.color.slice(1+channel*2,3+channel*2),16) || 0} onChange={e => { const values=[0,1,2].map(i=>parseInt(line.color.slice(1+i*2,3+i*2),16)||0); values[channel]=Math.max(0,Math.min(255,Number(e.target.value)||0)); updateLine(line.id,{color:'#'+values.map(v=>v.toString(16).padStart(2,'0')).join('')}) }}/></label>)}</div>
              <label className="field-label">Pantone reference (optional)</label>
              <input className="property-input" placeholder="e.g. PANTONE 186 C" value={pantoneCode} onChange={e => setPantoneCode(e.target.value)}/>
              <p className="drawer-help">线路与颜色一一对应。可用色块取色器或输入 HEX / RGB。Pantone 编号目前作为备注，不自动换算官方色值。</p>
            </div>}
          </div>}
        </aside>
        <section className="canvas-area">
          <div className="canvas-toolbar">
            <div className="breadcrumb"><span>WORKSPACE</span><span className="crumb-slash">/</span><strong>{project.name}</strong></div>
            <div className="canvas-tools">
              <button className="icon-button small" title="Undo (coming soon)" disabled><Undo2 size={15} /></button><button className="icon-button small" title="Redo (coming soon)" disabled><Redo2 size={15} /></button><span className="top-divider" />
              <button className="icon-button small" onClick={() => setZoom(z => Math.max(.25, z - .1))} title="Zoom out"><ZoomOut size={15} /></button><button className="zoom-value" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button><button className="icon-button small" onClick={() => setZoom(z => Math.min(3, z + .1))} title="Zoom in"><ZoomIn size={15} /></button><button className="icon-button small" onClick={fitCanvas} title="Fit canvas"><Maximize2 size={15} /></button>
            </div>
          </div>
          <div ref={viewportRef} className={`canvas-viewport tool-${activeTool}`} onPointerDown={onCanvasPointerDown} onPointerMove={onPointerMove} onPointerUp={finishPointer} onPointerCancel={finishPointer} onWheel={e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(z => Math.max(.25, Math.min(3, z * (e.deltaY < 0 ? 1.08 : .92)))) } }}>
            <div className="canvas-hint"><span className="hint-pulse" /> CANVAS · {activeTool === 'select' ? 'CLICK EMPTY CANVAS TO CREATE & CONNECT A STATION' : 'INFINITE WORKSPACE'}</div>
            <svg ref={svgRef} className="network-svg" width="100%" height="100%">
              <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
                {project.lines.map(l => {
                  const points = l.stations.map(getStation).filter((p): p is Station => Boolean(p))
                  if (points.length < 2) return null
                  const path = points.slice(1).reduce((d, b, i) => {
                    const a = points[i], dx = b.x - a.x, dy = b.y - a.y
                    const diagonal = Math.min(Math.abs(dx), Math.abs(dy))
                    const elbow = { x: a.x + Math.sign(dx) * diagonal, y: a.y + Math.sign(dy) * diagonal }
                    return d + ` L ${elbow.x} ${elbow.y} L ${b.x} ${b.y}`
                  }, `M ${points[0].x} ${points[0].y}`)
                  return <g key={l.id} onClick={e => { e.stopPropagation(); { setSelectedLine(l.id); setSelectedStation(null) } }} className="line-object">
                    <path d={path} fill="none" stroke="transparent" strokeWidth="20" strokeLinejoin="round" />
                    {l.infrastructure === 'ground' && <path d={path} fill="none" stroke="#68717b" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" opacity=".55" />}
                    {l.infrastructure === 'elevated' && <><path d={path} fill="none" stroke="#f1f3f5" strokeWidth="2" transform="translate(0 -5)" opacity=".9" /><path d={path} fill="none" stroke="#f1f3f5" strokeWidth="2" transform="translate(0 5)" opacity=".9" /></>}
                    <path d={path} fill="none" stroke={l.color} strokeWidth={selectedLine === l.id ? 8 : 6} strokeLinecap="round" strokeLinejoin="round" />
                  </g>
                })}
                {project.stations.map(s => <g key={s.id} className="station-object" onPointerDown={e => { if (activeTool === 'select') { e.stopPropagation(); setDragging({ id: s.id, pointer: worldPoint(e.clientX, e.clientY) }); e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId) } }} onClick={e => { e.stopPropagation(); handleStationClick(s.id) }}>
                  <circle cx={s.x} cy={s.y} r={selectedStation === s.id || lineStart === s.id ? 9 : 6.5} fill="#f4f5f0" stroke={lineStart === s.id ? '#d8f36a' : '#0b0e11'} strokeWidth="3" />
                  <text x={s.x} y={s.y - 16} textAnchor="middle" fill="#dfe4e7" fontSize="12" fontFamily="DM Sans, sans-serif">{s.name}</text>
                </g>)}
              </g>
            </svg>
            {project.stations.length === 0 && <div className="empty-state"><div className="empty-icon"><Map size={27} strokeWidth={1.3} /></div><div className="empty-title">Your network starts here.</div><p>点击空白画布即可创建站点，并自动连接到当前线路。</p><div className="empty-actions"><button onClick={() => addStation({x: viewportRef.current ? viewportRef.current.clientWidth / 2 : 400, y: viewportRef.current ? viewportRef.current.clientHeight / 2 : 300})}><CircleDot size={15} /> Add first station</button></div></div>}
            {lineStart && <div className="canvas-toast">连续点击车站以延长线路；按 Esc 结束绘制。</div>}
            <div className="canvas-coordinates">X: {Math.round(cursor.x)} &nbsp; Y: {Math.round(cursor.y)}</div>
          </div>
          <footer className="statusbar"><div><span className="status-indicator" /> READY <span className="status-divider">·</span> AUTO-SAVED LOCALLY</div><div className="status-right"><span>OCTILINEAR READY</span><span className="status-divider">·</span><span>SNAP {snap ? 'ON' : 'OFF'}</span><span className="status-divider">·</span><span>{Math.round(zoom * 100)}% VECTOR</span></div></footer>
        </section>
        <aside className="inspector">
          <div className="inspector-heading"><div><SlidersHorizontal size={16} /><span>INSPECTOR</span></div><button className="icon-button small"><Minus size={15} /></button></div>
          <div className="inspector-tabs"><button className="selected">Properties</button><button>Layers</button></div>
          <div className="inspector-content">
            {station ? <>
              <div className="section-heading"><span>STATION</span><span className="muted-tag">SELECTED</span></div>
              <label className="field-label">Station name</label><input className="property-input" value={station.name} onChange={e => updateStation(station.id, { name: e.target.value })} />
              <div className="property-row"><span>Position X</span><strong>{Math.round(station.x)}</strong></div><div className="property-row"><span>Position Y</span><strong>{Math.round(station.y)}</strong></div>
              <button className="delete-property" onClick={deleteSelection}><Trash2 size={13} /> Delete station</button>
            </> : line ? <>
              <div className="section-heading"><span>RAILWAY LINE</span><span className="muted-tag">SELECTED</span></div>
              <label className="field-label">Line name</label><input className="property-input" value={line.name} onChange={e => updateLine(line.id, { name: e.target.value })} />
              <label className="field-label field-gap">Line color</label><div className="color-options">{palette.map(c => <button key={c} className={line.color === c ? 'chosen' : ''} style={{ background: c }} onClick={() => updateLine(line.id, { color: c })} aria-label={c} />)}</div>
              <label className="field-label field-gap">Infrastructure</label><div className="infrastructure-options">
                <button className={(line.infrastructure || 'underground') === 'underground' ? 'chosen' : ''} onClick={() => updateLine(line.id, { infrastructure: 'underground' })}>Underground</button>
                <button className={line.infrastructure === 'ground' ? 'chosen' : ''} onClick={() => updateLine(line.id, { infrastructure: 'ground' })}>Ground</button>
                <button className={line.infrastructure === 'elevated' ? 'chosen' : ''} onClick={() => updateLine(line.id, { infrastructure: 'elevated' })}>Elevated</button>
              </div>
              <div className="property-row"><span>Connected stations</span><strong>{line.stations.length}</strong></div><button className="delete-property" onClick={deleteSelection}><Trash2 size={13} /> Delete line</button>
            </> : <>
              <div className="section-heading"><span>SELECTION</span><span className="muted-tag">0 ITEMS</span></div>
              <div className="selection-card"><div className="selection-symbol"><MousePointer2 size={17} /></div><div><strong>Nothing selected</strong><p>Select a station or railway segment on the canvas to inspect its properties.</p></div></div>
            </>}
            <div className="inspector-rule" /><div className="section-heading"><span>DOCUMENT</span><Activity size={14} className="muted-icon" /></div>
            <div className="property-row"><span>Name</span><strong>{project.name}</strong></div><div className="property-row"><span>Geometry</span><strong>Octilinear-ready</strong></div><div className="property-row"><span>Canvas</span><strong>Infinite</strong></div>
            <div className="inspector-rule" /><div className="section-heading"><span>NETWORK</span><span className="muted-tag">{project.stations.length ? 'ACTIVE' : 'EMPTY'}</span></div>
            <div className="network-stats"><div><strong>{project.stations.length}</strong><span>Stations</span></div><div><strong>{project.lines.length}</strong><span>Lines</span></div><div><strong>{project.lines.reduce((n, l) => n + Math.max(0, l.stations.length - 1), 0)}</strong><span>Segments</span></div></div>
            <button className="add-line-button" onClick={() => { const item: RailwayLine = {id:crypto.randomUUID(),name:`Line ${project.lines.length+1}`,color:palette[project.lines.length%palette.length],stations:[]}; setProject(v=>({...v,lines:[...v.lines,item]})); setSelectedLine(item.id); setActiveLineId(item.id); setSelectedStation(null); setDrawerOpen(true) }}><Plus size={14} /> Create railway line</button>
          </div>
          <div className="inspector-footer"><Layers3 size={14} /><span>DOCUMENT STRUCTURE</span><ChevronDown size={14} /></div>
        </aside>
      </section>
    </main>
  )
}
