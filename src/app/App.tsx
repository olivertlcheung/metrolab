import { useState } from 'react'
import {
  MousePointer2, Hand, GitBranch, CircleDot, MoveRight, Undo2, Redo2,
  ZoomIn, ZoomOut, Maximize2, Magnet, Layers3, Settings2, FolderOpen,
  Save, ChevronDown, Plus, Minus, Activity, Route, Map, SlidersHorizontal
} from 'lucide-react'

type Tool = 'select' | 'pan' | 'station' | 'line'

const tools: { id: Tool; label: string; shortcut: string; icon: typeof MousePointer2 }[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2 },
  { id: 'pan', label: 'Pan canvas', shortcut: 'H', icon: Hand },
  { id: 'station', label: 'Add station', shortcut: 'S', icon: CircleDot },
  { id: 'line', label: 'Draw line', shortcut: 'L', icon: GitBranch },
]

export default function App() {
  const [activeTool, setActiveTool] = useState<Tool>('select')
  const [zoom, setZoom] = useState(100)
  const [snap, setSnap] = useState(true)
  const [selected, setSelected] = useState('canvas')

  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Route size={19} strokeWidth={2.4} /></div>
          <span>METRO<span className="brand-light">LAB</span></span>
          <span className="version">STUDIO</span>
        </div>
        <div className="project-name">Untitled Network <span className="saved-dot" /></div>
        <div className="top-actions">
          <button className="icon-button" title="Open project"><FolderOpen size={16} /></button>
          <button className="icon-button" title="Save project"><Save size={16} /></button>
          <span className="top-divider" />
          <button className="text-button" onClick={() => setZoom(100)}>Reset view</button>
          <button className="publish-button"><Plus size={15} /> New project</button>
        </div>
      </header>

      <section className="workspace">
        <aside className="tool-rail">
          <div className="rail-label">TOOLS</div>
          {tools.map(({ id, label, shortcut, icon: Icon }) => (
            <button key={id} className={`tool-button ${activeTool === id ? 'active' : ''}`} onClick={() => setActiveTool(id)} title={`${label} (${shortcut})`}>
              <Icon size={19} />
              <span>{label}</span>
              <kbd>{shortcut}</kbd>
            </button>
          ))}
          <div className="rail-separator" />
          <button className="tool-button" title="Add annotation"><MoveRight size={18} /><span>Annotation</span></button>
          <div className="rail-bottom">
            <button className={`tool-button compact ${snap ? 'active-soft' : ''}`} onClick={() => setSnap(!snap)} title="Toggle snapping"><Magnet size={18} /><span>Snap</span></button>
            <button className="tool-button compact" title="Preferences"><Settings2 size={18} /><span>Settings</span></button>
          </div>
        </aside>

        <section className="canvas-area" onClick={() => setSelected('canvas')}>
          <div className="canvas-toolbar">
            <div className="breadcrumb"><span>WORKSPACE</span><span className="crumb-slash">/</span><strong>Untitled Network</strong></div>
            <div className="canvas-tools">
              <button className="icon-button small" title="Undo"><Undo2 size={15} /></button>
              <button className="icon-button small" title="Redo"><Redo2 size={15} /></button>
              <span className="top-divider" />
              <button className="icon-button small" onClick={() => setZoom(Math.max(25, zoom - 10))} title="Zoom out"><ZoomOut size={15} /></button>
              <button className="zoom-value" onClick={() => setZoom(100)}>{zoom}%</button>
              <button className="icon-button small" onClick={() => setZoom(Math.min(200, zoom + 10))} title="Zoom in"><ZoomIn size={15} /></button>
              <button className="icon-button small" title="Fit canvas"><Maximize2 size={15} /></button>
            </div>
          </div>

          <div className="canvas-viewport">
            <div className="canvas-hint"><span className="hint-pulse" /> CANVAS · INFINITE WORKSPACE</div>
            <div className="empty-state">
              <div className="empty-icon"><Map size={27} strokeWidth={1.3} /></div>
              <div className="empty-title">Your network starts here.</div>
              <p>Choose a tool and begin designing your schematic railway.</p>
              <div className="empty-actions">
                <button onClick={(e) => { e.stopPropagation(); setActiveTool('station') }}><CircleDot size={15} /> Add first station</button>
                <button className="secondary" onClick={(e) => { e.stopPropagation(); setActiveTool('line') }}><GitBranch size={15} /> Draw a line</button>
              </div>
            </div>
            <div className="canvas-coordinates">X: 0&nbsp;&nbsp; Y: 0</div>
          </div>

          <footer className="statusbar">
            <div><span className="status-indicator" /> READY <span className="status-divider">·</span> NO UNSAVED CHANGES</div>
            <div className="status-right"><span>OCTILINEAR</span><span className="status-divider">·</span><span>SNAP {snap ? 'ON' : 'OFF'}</span><span className="status-divider">·</span><span>100% VECTOR</span></div>
          </footer>
        </section>

        <aside className="inspector">
          <div className="inspector-heading"><div><SlidersHorizontal size={16} /><span>INSPECTOR</span></div><button className="icon-button small"><Minus size={15} /></button></div>
          <div className="inspector-tabs"><button className="selected">Properties</button><button>Layers</button></div>
          <div className="inspector-content">
            <div className="section-heading"><span>SELECTION</span><span className="muted-tag">0 ITEMS</span></div>
            <div className="selection-card">
              <div className="selection-symbol"><MousePointer2 size={17} /></div>
              <div><strong>Nothing selected</strong><p>Select an object on the canvas to inspect its properties.</p></div>
            </div>
            <div className="inspector-rule" />
            <div className="section-heading"><span>DOCUMENT</span><Activity size={14} className="muted-icon" /></div>
            <div className="property-row"><span>Name</span><strong>Untitled Network</strong></div>
            <div className="property-row"><span>Geometry</span><strong>Octilinear</strong></div>
            <div className="property-row"><span>Canvas</span><strong>Infinite</strong></div>
            <div className="inspector-rule" />
            <div className="section-heading"><span>NETWORK</span><span className="muted-tag">EMPTY</span></div>
            <div className="network-stats">
              <div><strong>0</strong><span>Stations</span></div>
              <div><strong>0</strong><span>Lines</span></div>
              <div><strong>0</strong><span>Segments</span></div>
            </div>
            <button className="add-line-button" onClick={() => setActiveTool('line')}><Plus size={14} /> Create first line</button>
          </div>
          <div className="inspector-footer"><Layers3 size={14} /><span>DOCUMENT STRUCTURE</span><ChevronDown size={14} /></div>
        </aside>
      </section>
    </main>
  )
}