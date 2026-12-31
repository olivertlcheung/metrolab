import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createClient, type Session } from '@supabase/supabase-js'
import {
  MousePointer2, Hand, Undo2, Redo2, ZoomIn, ZoomOut,
  Maximize2, Minimize2, PanelLeft, Magnet, Layers3, FolderOpen, Save, ChevronDown, ChevronRight, Plus,
  Minus, Activity, Route, SlidersHorizontal, Trash2, Download, Settings2
} from 'lucide-react'

type Tool = 'select' | 'pan'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null
type Station = { id: string; x: number; y: number; name: string; inService?: boolean }
type Infrastructure = 'underground' | 'ground' | 'elevated'
type SegmentStyle = 'smart' | 'diagonal' | 'orthogonal'
type RailwayLine = { id: string; name: string; color: string; stations: string[]; segmentInfrastructure?: Record<string, Infrastructure>; segmentStyles?: Record<string, SegmentStyle>; segmentReversed?: Record<string, boolean>; segmentRouteBreaks?: Record<string, boolean>; segmentRouteStarts?: Record<string, boolean>; segmentInService?: Record<string, boolean>; infrastructure?: Infrastructure }
type Project = { name: string; stations: Station[]; lines: RailwayLine[]; nextStationNumber?: number; cornerRadius?: number }
type Point = { x: number; y: number }
function roundedPolylinePath(points: Point[], radius: number): string {
  if (points.length < 2) return ''
  if (radius <= 0 || points.length === 2) return 'M ' + points.map(p => `${p.x} ${p.y}`).join(' L ')
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1], corner = points[i], next = points[i + 1]
    const inX = prev.x - corner.x, inY = prev.y - corner.y, outX = next.x - corner.x, outY = next.y - corner.y
    const inLength = Math.hypot(inX, inY), outLength = Math.hypot(outX, outY)
    if (!inLength || !outLength) continue
    const ux = inX / inLength, uy = inY / inLength, vx = outX / outLength, vy = outY / outLength
    const dot = Math.max(-1, Math.min(1, ux * vx + uy * vy)), angle = Math.acos(dot)
    if (angle < 0.001 || Math.abs(Math.PI - angle) < 0.001) { d += ` L ${corner.x} ${corner.y}`; continue }
    // For a circular fillet, tangent distance = r / tan(interiorAngle / 2).
    // Clamp it so short neighboring segments keep enough straight track.
    const tangent = Math.min(radius / Math.tan(angle / 2), inLength * 0.45, outLength * 0.45)
    const effectiveRadius = tangent * Math.tan(angle / 2)
    const start = { x: corner.x + ux * tangent, y: corner.y + uy * tangent }
    const end = { x: corner.x + vx * tangent, y: corner.y + vy * tangent }
    // The path travels opposite to the incoming corner-to-prev vector.
    const cross = ux * vy - uy * vx
    d += ` L ${start.x} ${start.y} A ${effectiveRadius} ${effectiveRadius} 0 0 ${cross < 0 ? 1 : 0} ${end.x} ${end.y}`
  }
  const last = points[points.length - 1]
  return d + ` L ${last.x} ${last.y}`
}

type Language = 'en' | 'zh-CN' | 'zh-TW' | 'fr' | 'ja' | 'ko' | 'es'
const entryCopy: Record<Language, { eyebrow: string; title: string; subtitle: string; signIn: string; createAccount: string; guest: string; language: string; soon: string }> = {
  en: { eyebrow: 'NETWORK DESIGN STUDIO', title: 'Welcome to MetroLab', subtitle: 'Design, explore, and build your own transit network.', signIn: 'Sign in', createAccount: 'Create an account', guest: 'Continue as a guest', language: 'Language', soon: 'Coming soon' },
  'zh-CN': { eyebrow: '路网设计工作室', title: '欢迎来到 MetroLab', subtitle: '设计、探索并构建属于你的轨道交通网络。', signIn: '登录', createAccount: '创建账户', guest: '以访客身份继续', language: '语言', soon: '即将推出' },
  'zh-TW': { eyebrow: '路網設計工作室', title: '歡迎來到 MetroLab', subtitle: '設計、探索並建立專屬的軌道交通路網。', signIn: '登入', createAccount: '建立帳戶', guest: '以訪客身分繼續', language: '語言', soon: '即將推出' },
  fr: { eyebrow: 'STUDIO DE CONCEPTION DE RÉSEAUX', title: 'Bienvenue sur MetroLab', subtitle: 'Concevez et explorez votre propre réseau de transport.', signIn: 'Se connecter', createAccount: 'Créer un compte', guest: 'Continuer en tant qu’invité', language: 'Langue', soon: 'Bientôt disponible' },
  ja: { eyebrow: 'ネットワークデザインスタジオ', title: 'MetroLabへようこそ', subtitle: '自分だけの交通ネットワークを設計・探索しましょう。', signIn: 'ログイン', createAccount: 'アカウントを作成', guest: 'ゲストとして続行', language: '言語', soon: '近日公開' },
  ko: { eyebrow: '네트워크 디자인 스튜디오', title: 'MetroLab에 오신 것을 환영합니다', subtitle: '나만의 교통 네트워크를 설계하고 탐색하세요.', signIn: '로그인', createAccount: '계정 만들기', guest: '게스트로 계속하기', language: '언어', soon: '출시 예정' },
  es: { eyebrow: 'ESTUDIO DE DISEÑO DE REDES', title: 'Te damos la bienvenida a MetroLab', subtitle: 'Diseña y explora tu propia red de transporte.', signIn: 'Iniciar sesión', createAccount: 'Crear una cuenta', guest: 'Continuar como invitado', language: 'Idioma', soon: 'Próximamente' },
}
const languageOptions: { code: Language; label: string }[] = [
  { code: 'en', label: 'English' }, { code: 'zh-CN', label: '简体中文' }, { code: 'zh-TW', label: '繁體中文' },
  { code: 'fr', label: 'Français' }, { code: 'ja', label: '日本語' }, { code: 'ko', label: '한국어' }, { code: 'es', label: 'Español' },
]
const translations: Record<Language, Record<string, string>> = {
en: {inService:'In service',continuousDrawing:'Continuous drawing',addStation:'Add station',cornerRadius:'Corner radius',settings:'Settings',doubleClickStationToEdit:'Double-click a station to edit its position',spaceToPauseDrawing:'Press Space to toggle station adding',customize:'Customize',fontFamily:'Font family',stationFontSize:'Station label size',trackWidth:'Railway line width',canvasColor:'Canvas color',black:'Black',deepBlue:'Deep blue',white:'White',beige:'Beige',clickCanvas:'Click the canvas ',emptyHintRest:'to create a station and automatically connect it to the active line.',tools:'TOOLS',language:'LANGUAGE',selectCreate:'Select / Create',panCanvas:'Pan canvas',smartSegment:'Smart segment',reverseSegment:'Reverse direction',diagonalSegment:'Diagonal segment',orthogonalSegment:'Non-diagonal segment',delete:'Delete',deleteSelected:'Delete selected object',snapGrid:'Snap to grid',toggleSnap:'Toggle snapping',exportJson:'Export JSON',importProject:'Import project',exportProjectJson:'Export project JSON',exportSvg:'Export SVG',fitView:'Fit view',newProject:'New project',confirmNew:'Create a new project? Your current project is saved locally.',toggleLines:'Toggle railway lines',collapse:'Collapse',lines:'Lines',railwayLines:'RAILWAY LINES',newLine:'New line',lineColor:'LINE COLOR',customColor:'Custom color · HEX / RGB',hexColor:'Hex color',pantone:'Pantone reference (optional)',pantonePlaceholder:'e.g. PANTONE 186 C',pantoneHelp:'Each line has its own color. Choose a swatch or enter HEX / RGB. Pantone numbers are notes only and are not converted to official color values.',workspace:'WORKSPACE',undo:'Undo (coming soon)',redo:'Redo (coming soon)',zoomOut:'Zoom out',zoomIn:'Zoom in',fitCanvas:'Fit canvas',emptyHint:'Click the canvas to create a station and automatically connect it to the active line.',finishLine:'Click a station to start a new continuous drawing session.',ready:'READY',autosaved:'AUTO-SAVED LOCALLY',octilinear:'OCTILINEAR READY',snap:'SNAP',on:'ON',off:'OFF',vector:'VECTOR',inspector:'INSPECTOR',properties:'Properties',layers:'Layers',station:'STATION',selected:'SELECTED',stationName:'Station name',positionX:'Position X',positionY:'Position Y',deleteStation:'Delete station',railwayLine:'RAILWAY LINE',lineName:'Line name',lineColorLabel:'Line color',infrastructure:'Infrastructure',underground:'Underground',ground:'Ground',elevated:'Elevated',connectedStations:'Connected stations',deleteLine:'Delete line',selection:'SELECTION',nothingSelected:'Nothing selected',selectToInspect:'Select a station or railway segment on the canvas to inspect its properties.',document:'DOCUMENT',name:'Name',geometry:'Geometry',octilinearReady:'Octilinear-ready',canvas:'Canvas',infinite:'Infinite',network:'NETWORK',active:'ACTIVE',empty:'EMPTY',stations:'Stations',segments:'Segments',createLine:'Create railway line',documentStructure:'DOCUMENT STRUCTURE',invalidProject:'Unable to read this project file. Please make sure it is a MetroLab JSON file.',zeroItems:'0 ITEMS',autoSavedTitle:'Auto-saved locally',appTitle:'MetroLab — Network Design Studio',stationPrefix:'Station',linePrefix:'Line',untitled:'Untitled Network',layerTracks:'Railway tracks',layerInfrastructure:'Infrastructure',layerStations:'Stations',layerLabels:'Station labels',layerHelp:'Toggle the visibility of each drawing layer.'},
'zh-CN': {inService:'投入运营',continuousDrawing:'连续画线',addStation:'添加站点',cornerRadius:'转角圆弧半径',settings:'设置',doubleClickStationToEdit:'双击站点以编辑其位置',spaceToPauseDrawing:'按空格键切换添加站点',customize:'自定义',fontFamily:'字体',stationFontSize:'站名字号',trackWidth:'线路宽度',canvasColor:'画布颜色',black:'黑色',deepBlue:'深蓝色',white:'白色',beige:'米黄色',clickCanvas:'点击画布',emptyHintRest:'即可创建站点，并自动连接到当前线路。',tools:'工具',language:'语言',selectCreate:'选择 / 创建',panCanvas:'平移画布',smartSegment:'智能线段',reverseSegment:'反转线段走向',diagonalSegment:'斜向线段',orthogonalSegment:'非斜向线段',delete:'删除',deleteSelected:'删除所选对象',snapGrid:'网格吸附',toggleSnap:'切换网格吸附',exportJson:'导出 JSON',importProject:'导入项目',exportProjectJson:'导出项目 JSON',exportSvg:'导出 SVG',fitView:'适应视图',newProject:'新建项目',confirmNew:'确定创建新项目吗？当前项目已保存在本机。',toggleLines:'切换线路面板',collapse:'收起',lines:'线路',railwayLines:'铁路线路',newLine:'新建线路',lineColor:'线路颜色',customColor:'自定义颜色 · HEX / RGB',hexColor:'HEX 颜色',pantone:'潘通色号（可选）',pantonePlaceholder:'例如 PANTONE 186 C',pantoneHelp:'每条线路对应一种颜色。可选择色块或输入 HEX / RGB。潘通编号目前仅作备注，不会自动转换为官方色值。',workspace:'工作区',undo:'撤销（即将推出）',redo:'重做（即将推出）',zoomOut:'缩小',zoomIn:'放大',fitCanvas:'适应画布',emptyHint:'点击画布即可创建站点，并自动连接到当前线路。',finishLine:'点击站点即可开始新的连续绘制。',ready:'就绪',autosaved:'已自动保存在本机',octilinear:'八方向线路就绪',snap:'吸附',on:'开启',off:'关闭',vector:'矢量',inspector:'属性检查器',properties:'属性',layers:'图层',station:'站点',selected:'已选中',stationName:'站点名称',positionX:'X 坐标',positionY:'Y 坐标',deleteStation:'删除站点',railwayLine:'铁路线路',lineName:'线路名称',lineColorLabel:'线路颜色',infrastructure:'基础设施类型',underground:'地下',ground:'地面',elevated:'高架',connectedStations:'已连接站点',deleteLine:'删除线路',selection:'选择',nothingSelected:'未选择对象',selectToInspect:'在画布上选择站点或线路，以查看其属性。',document:'文档',name:'名称',geometry:'几何布局',octilinearReady:'八方向布局',canvas:'画布',infinite:'无限画布',network:'路网',active:'有内容',empty:'空',stations:'站点',segments:'区间',createLine:'创建铁路线路',documentStructure:'文档结构',invalidProject:'无法读取此项目文件。请确认它是 MetroLab JSON 文件。',zeroItems:'0 个对象',autoSavedTitle:'已自动保存在本机',appTitle:'MetroLab — 路网设计工作室',stationPrefix:'站点',linePrefix:'线路',untitled:'未命名路网',layerTracks:'铁路轨道',layerInfrastructure:'基础设施装饰',layerStations:'站点符号',layerLabels:'站点名称',layerHelp:'控制各绘图图层的显示与隐藏。'},
'zh-TW': {inService:'營運中',continuousDrawing:'連續繪線',addStation:'新增車站',cornerRadius:'轉角圓弧半徑',settings:'設定',doubleClickStationToEdit:'雙擊車站以編輯其位置',spaceToPauseDrawing:'按空白鍵切換新增車站',customize:'自訂',fontFamily:'字體',stationFontSize:'站名大小',trackWidth:'路線寬度',canvasColor:'畫布顏色',black:'黑色',deepBlue:'深藍色',white:'白色',beige:'米黃色',clickCanvas:'點擊畫布',emptyHintRest:'即可建立車站，並自動連接至目前路線。',tools:'工具',language:'語言',selectCreate:'選取 / 建立',panCanvas:'平移畫布',smartSegment:'智慧線段',reverseSegment:'反轉線段走向',diagonalSegment:'斜向線段',orthogonalSegment:'非斜向線段',delete:'刪除',deleteSelected:'刪除所選物件',snapGrid:'格線吸附',toggleSnap:'切換格線吸附',exportJson:'匯出 JSON',importProject:'匯入專案',exportProjectJson:'匯出專案 JSON',exportSvg:'匯出 SVG',fitView:'符合視圖',newProject:'新增專案',confirmNew:'確定要建立新專案嗎？目前專案已儲存在本機。',toggleLines:'切換路線面板',collapse:'收合',lines:'路線',railwayLines:'鐵道路線',newLine:'新增路線',lineColor:'路線顏色',customColor:'自訂顏色 · HEX / RGB',hexColor:'HEX 色碼',pantone:'Pantone 色號（選填）',pantonePlaceholder:'例如 PANTONE 186 C',pantoneHelp:'每條路線各自使用一種顏色。可選擇色票或輸入 HEX / RGB。Pantone 編號目前僅作備註，不會自動轉換為官方色值。',workspace:'工作區',undo:'復原（即將推出）',redo:'重做（即將推出）',zoomOut:'縮小',zoomIn:'放大',fitCanvas:'符合畫布',emptyHint:'點擊畫布即可建立車站，並自動連接至目前路線。',finishLine:'點擊車站即可開始新的連續繪製。',ready:'就緒',autosaved:'已自動儲存於本機',octilinear:'八方向路線就緒',snap:'吸附',on:'開啟',off:'關閉',vector:'向量',inspector:'屬性檢查器',properties:'屬性',layers:'圖層',station:'車站',selected:'已選取',stationName:'車站名稱',positionX:'X 座標',positionY:'Y 座標',deleteStation:'刪除車站',railwayLine:'鐵道路線',lineName:'路線名稱',lineColorLabel:'路線顏色',infrastructure:'基礎設施類型',underground:'地下',ground:'地面',elevated:'高架',connectedStations:'已連接車站',deleteLine:'刪除路線',selection:'選取',nothingSelected:'尚未選取物件',selectToInspect:'在畫布上選取車站或路線，以檢視其屬性。',document:'文件',name:'名稱',geometry:'幾何配置',octilinearReady:'八方向配置',canvas:'畫布',infinite:'無限畫布',network:'路網',active:'使用中',empty:'空白',stations:'車站',segments:'路段',createLine:'建立鐵道路線',documentStructure:'文件結構',invalidProject:'無法讀取此專案檔案。請確認它是 MetroLab JSON 檔案。',zeroItems:'0 個物件',autoSavedTitle:'已自動儲存於本機',appTitle:'MetroLab — 路網設計工作室',stationPrefix:'車站',linePrefix:'路線',untitled:'未命名路網',layerTracks:'鐵道路軌',layerInfrastructure:'基礎設施裝飾',layerStations:'車站符號',layerLabels:'車站名稱',layerHelp:'控制各繪圖圖層的顯示與隱藏。'},
fr: {inService:'En service',continuousDrawing:'Tracé continu',addStation:'Ajouter une station',cornerRadius:'Rayon des arrondis',settings:'Paramètres',doubleClickStationToEdit:'Double-cliquez sur une station pour modifier sa position',spaceToPauseDrawing:'Appuyez sur Espace pour activer ou désactiver l’ajout de stations',customize:'Personnaliser',fontFamily:'Police',stationFontSize:'Taille du nom de station',trackWidth:'Épaisseur des lignes',canvasColor:'Couleur du canevas',black:'Noir',deepBlue:'Bleu foncé',white:'Blanc',beige:'Beige',clickCanvas:'Cliquez sur le canevas ',emptyHintRest:'pour créer une station et la relier automatiquement à la ligne active.',tools:'OUTILS',language:'LANGUE',selectCreate:'Sélectionner / Créer',panCanvas:'Déplacer le canevas',smartSegment:'Tracé intelligent',reverseSegment:'Inverser le tracé',diagonalSegment:'Segment diagonal',orthogonalSegment:'Segment orthogonal',delete:'Supprimer',deleteSelected:'Supprimer l’objet sélectionné',snapGrid:'Aligner sur la grille',toggleSnap:'Activer / désactiver l’alignement',exportJson:'Exporter JSON',importProject:'Importer un projet',exportProjectJson:'Exporter le projet JSON',exportSvg:'Exporter SVG',fitView:'Ajuster la vue',newProject:'Nouveau projet',confirmNew:'Créer un nouveau projet ? Le projet actuel est enregistré localement.',toggleLines:'Afficher les lignes',collapse:'Réduire',lines:'Lignes',railwayLines:'LIGNES FERROVIAIRES',newLine:'Nouvelle ligne',lineColor:'COULEUR DE LA LIGNE',customColor:'Couleur personnalisée · HEX / RGB',hexColor:'Couleur HEX',pantone:'Référence Pantone (facultatif)',pantonePlaceholder:'ex. PANTONE 186 C',pantoneHelp:'Chaque ligne possède sa couleur. Choisissez une nuance ou saisissez HEX / RGB. Les références Pantone sont uniquement des notes et ne sont pas converties.',workspace:'ESPACE DE TRAVAIL',undo:'Annuler (bientôt disponible)',redo:'Rétablir (bientôt disponible)',zoomOut:'Dézoomer',zoomIn:'Zoomer',fitCanvas:'Ajuster le canevas',emptyHint:'Cliquez sur le canevas pour créer une station et la relier automatiquement à la ligne active.',finishLine:'Cliquez sur une station pour commencer un nouveau tracé continu.',ready:'PRÊT',autosaved:'ENREGISTRÉ LOCALEMENT',octilinear:'TRACÉ OCTILIGNE PRÊT',snap:'GRILLE',on:'ACTIVÉ',off:'DÉSACTIVÉ',vector:'VECTORIEL',inspector:'INSPECTEUR',properties:'Propriétés',layers:'Calques',station:'STATION',selected:'SÉLECTIONNÉ',stationName:'Nom de la station',positionX:'Position X',positionY:'Position Y',deleteStation:'Supprimer la station',railwayLine:'LIGNE FERROVIAIRE',lineName:'Nom de la ligne',lineColorLabel:'Couleur de la ligne',infrastructure:'Infrastructure',underground:'Souterrain',ground:'Au sol',elevated:'Aérien',connectedStations:'Stations connectées',deleteLine:'Supprimer la ligne',selection:'SÉLECTION',nothingSelected:'Aucun élément sélectionné',selectToInspect:'Sélectionnez une station ou un segment sur le canevas pour afficher ses propriétés.',document:'DOCUMENT',name:'Nom',geometry:'Géométrie',octilinearReady:'Tracé octiligne',canvas:'Canevas',infinite:'Infini',network:'RÉSEAU',active:'ACTIF',empty:'VIDE',stations:'Stations',segments:'Segments',createLine:'Créer une ligne ferroviaire',documentStructure:'STRUCTURE DU DOCUMENT',invalidProject:'Impossible de lire ce fichier. Vérifiez qu’il s’agit d’un fichier JSON MetroLab.',zeroItems:'0 ÉLÉMENT',autoSavedTitle:'Enregistré localement',appTitle:'MetroLab — Studio de conception ferroviaire',stationPrefix:'Station',linePrefix:'Ligne',untitled:'Réseau sans titre',layerTracks:'Voies ferrées',layerInfrastructure:'Infrastructure',layerStations:'Stations',layerLabels:'Noms des stations',layerHelp:'Afficher ou masquer chaque calque.'},
ja: {inService:'営業中',continuousDrawing:'連続描画',addStation:'駅を追加',cornerRadius:'角の丸み半径',settings:'設定',doubleClickStationToEdit:'駅をダブルクリックして位置を編集',spaceToPauseDrawing:'スペースキーで駅の追加を切り替え',customize:'カスタマイズ',fontFamily:'フォント',stationFontSize:'駅名サイズ',trackWidth:'路線の太さ',canvasColor:'キャンバスの色',black:'黒',deepBlue:'濃紺',white:'白',beige:'ベージュ',clickCanvas:'キャンバスをクリック ',emptyHintRest:'すると駅が作成され、現在の路線に自動接続されます。',tools:'ツール',language:'言語',selectCreate:'選択 / 作成',panCanvas:'キャンバスを移動',smartSegment:'スマート区間',reverseSegment:'経路を反転',diagonalSegment:'斜めの区間',orthogonalSegment:'直角の区間',delete:'削除',deleteSelected:'選択した項目を削除',snapGrid:'グリッドにスナップ',toggleSnap:'スナップ切替',exportJson:'JSONを書き出す',importProject:'プロジェクトを読み込む',exportProjectJson:'プロジェクトJSONを書き出す',exportSvg:'SVGを書き出す',fitView:'表示に合わせる',newProject:'新規プロジェクト',confirmNew:'新しいプロジェクトを作成しますか？現在のプロジェクトはローカルに保存されています。',toggleLines:'路線パネルを切り替え',collapse:'閉じる',lines:'路線',railwayLines:'鉄道路線',newLine:'新しい路線',lineColor:'路線の色',customColor:'カスタムカラー · HEX / RGB',hexColor:'HEXカラー',pantone:'Pantone参照（任意）',pantonePlaceholder:'例：PANTONE 186 C',pantoneHelp:'各路線に個別の色を設定できます。色見本またはHEX / RGBを入力してください。Pantone番号はメモとして保存され、公式色への変換は行いません。',workspace:'ワークスペース',undo:'元に戻す（近日対応）',redo:'やり直す（近日対応）',zoomOut:'縮小',zoomIn:'拡大',fitCanvas:'キャンバスに合わせる',emptyHint:'キャンバスをクリックすると駅が作成され、現在の路線に自動接続されます。',finishLine:'駅をクリックすると新しい連続描画を開始します。',ready:'準備完了',autosaved:'ローカルに自動保存済み',octilinear:'八方向ルート対応',snap:'スナップ',on:'オン',off:'オフ',vector:'ベクター',inspector:'インスペクター',properties:'プロパティ',layers:'レイヤー',station:'駅',selected:'選択中',stationName:'駅名',positionX:'X座標',positionY:'Y座標',deleteStation:'駅を削除',railwayLine:'鉄道路線',lineName:'路線名',lineColorLabel:'路線の色',infrastructure:'インフラ',underground:'地下',ground:'地上',elevated:'高架',connectedStations:'接続駅数',deleteLine:'路線を削除',selection:'選択',nothingSelected:'何も選択されていません',selectToInspect:'キャンバス上の駅または路線区間を選択すると、プロパティを確認できます。',document:'ドキュメント',name:'名前',geometry:'ジオメトリ',octilinearReady:'八方向レイアウト',canvas:'キャンバス',infinite:'無限',network:'ネットワーク',active:'有効',empty:'空',stations:'駅',segments:'区間',createLine:'鉄道路線を作成',documentStructure:'ドキュメント構造',invalidProject:'プロジェクトファイルを読み込めません。MetroLab JSONファイルか確認してください。',zeroItems:'0 件',autoSavedTitle:'ローカルに自動保存済み',appTitle:'MetroLab — 鉄道ネットワーク設計スタジオ',stationPrefix:'駅',linePrefix:'路線',untitled:'名称未設定ネットワーク',layerTracks:'線路',layerInfrastructure:'インフラ装飾',layerStations:'駅記号',layerLabels:'駅名',layerHelp:'各レイヤーの表示・非表示を切り替えます。'},
ko: {inService:'운행 중',continuousDrawing:'연속 그리기',addStation:'역 추가',cornerRadius:'모서리 곡률 반경',settings:'설정',doubleClickStationToEdit:'역을 더블 클릭하여 위치 편집',spaceToPauseDrawing:'스페이스 키를 눌러 연속 그리기를 중단하세요',customize:'사용자 지정',fontFamily:'글꼴',stationFontSize:'역 이름 크기',trackWidth:'노선 두께',canvasColor:'캔버스 색상',black:'검정',deepBlue:'짙은 파랑',white:'흰색',beige:'베이지',clickCanvas:'캔버스를 클릭하면 ',emptyHintRest:'역이 생성되고 현재 노선에 자동으로 연결됩니다.',tools:'도구',language:'언어',selectCreate:'선택 / 만들기',panCanvas:'캔버스 이동',smartSegment:'스마트 구간',reverseSegment:'경로 반전',diagonalSegment:'대각선 구간',orthogonalSegment:'수평·수직 구간',delete:'삭제',deleteSelected:'선택 항목 삭제',snapGrid:'격자에 맞춤',toggleSnap:'격자 맞춤 전환',exportJson:'JSON 내보내기',importProject:'프로젝트 가져오기',exportProjectJson:'프로젝트 JSON 내보내기',exportSvg:'SVG 내보내기',fitView:'화면에 맞춤',newProject:'새 프로젝트',confirmNew:'새 프로젝트를 만드시겠습니까? 현재 프로젝트는 로컬에 저장되어 있습니다.',toggleLines:'노선 패널 전환',collapse:'접기',lines:'노선',railwayLines:'철도 노선',newLine:'새 노선',lineColor:'노선 색상',customColor:'사용자 지정 색상 · HEX / RGB',hexColor:'HEX 색상',pantone:'Pantone 참조(선택)',pantonePlaceholder:'예: PANTONE 186 C',pantoneHelp:'각 노선은 고유한 색상을 사용합니다. 색상 견본을 선택하거나 HEX / RGB를 입력하세요. Pantone 번호는 메모로만 사용되며 공식 색상으로 변환되지 않습니다.',workspace:'작업 공간',undo:'실행 취소(준비 중)',redo:'다시 실행(준비 중)',zoomOut:'축소',zoomIn:'확대',fitCanvas:'캔버스에 맞춤',emptyHint:'캔버스를 클릭하면 역이 생성되고 현재 노선에 자동으로 연결됩니다.',finishLine:'역을 클릭하면 새로운 연속 그리기를 시작합니다.',ready:'준비 완료',autosaved:'로컬에 자동 저장됨',octilinear:'8방향 경로 준비',snap:'격자 맞춤',on:'켜짐',off:'꺼짐',vector:'벡터',inspector:'속성 패널',properties:'속성',layers:'레이어',station:'역',selected:'선택됨',stationName:'역 이름',positionX:'X 위치',positionY:'Y 위치',deleteStation:'역 삭제',railwayLine:'철도 노선',lineName:'노선 이름',lineColorLabel:'노선 색상',infrastructure:'인프라',underground:'지하',ground:'지상',elevated:'고가',connectedStations:'연결된 역',deleteLine:'노선 삭제',selection:'선택',nothingSelected:'선택된 항목 없음',selectToInspect:'캔버스에서 역 또는 노선 구간을 선택해 속성을 확인하세요.',document:'문서',name:'이름',geometry:'기하 구조',octilinearReady:'8방향 레이아웃',canvas:'캔버스',infinite:'무한',network:'네트워크',active:'활성',empty:'비어 있음',stations:'역',segments:'구간',createLine:'철도 노선 만들기',documentStructure:'문서 구조',invalidProject:'프로젝트 파일을 읽을 수 없습니다. MetroLab JSON 파일인지 확인하세요.',zeroItems:'항목 0개',autoSavedTitle:'로컬에 자동 저장됨',appTitle:'MetroLab — 철도 네트워크 디자인 스튜디오',stationPrefix:'역',linePrefix:'노선',untitled:'제목 없는 네트워크',layerTracks:'철도 선로',layerInfrastructure:'인프라 장식',layerStations:'역 기호',layerLabels:'역 이름',layerHelp:'각 도면 레이어의 표시 여부를 전환합니다.'},
es: {inService:'En servicio',continuousDrawing:'Dibujo continuo',addStation:'Añadir estación',cornerRadius:'Radio de las esquinas',settings:'Ajustes',doubleClickStationToEdit:'Haz doble clic en una estación para editar su posición',spaceToPauseDrawing:'Pulsa la barra espaciadora para interrumpir el trazado continuo',customize:'Personalizar',fontFamily:'Fuente',stationFontSize:'Tamaño del nombre de estación',trackWidth:'Grosor de línea',canvasColor:'Color del lienzo',black:'Negro',deepBlue:'Azul oscuro',white:'Blanco',beige:'Beige',clickCanvas:'Haz clic en el lienzo ',emptyHintRest:'para crear una estación y conectarla automáticamente a la línea activa.',tools:'HERRAMIENTAS',language:'IDIOMA',selectCreate:'Seleccionar / Crear',panCanvas:'Mover el lienzo',smartSegment:'Tramo inteligente',reverseSegment:'Invertir trazado',diagonalSegment:'Tramo diagonal',orthogonalSegment:'Tramo ortogonal',delete:'Eliminar',deleteSelected:'Eliminar objeto seleccionado',snapGrid:'Ajustar a la cuadrícula',toggleSnap:'Alternar ajuste',exportJson:'Exportar JSON',importProject:'Importar proyecto',exportProjectJson:'Exportar proyecto JSON',exportSvg:'Exportar SVG',fitView:'Ajustar vista',newProject:'Nuevo proyecto',confirmNew:'¿Crear un proyecto nuevo? El proyecto actual está guardado localmente.',toggleLines:'Mostrar panel de líneas',collapse:'Contraer',lines:'Líneas',railwayLines:'LÍNEAS FERROVIARIAS',newLine:'Nueva línea',lineColor:'COLOR DE LÍNEA',customColor:'Color personalizado · HEX / RGB',hexColor:'Color HEX',pantone:'Referencia Pantone (opcional)',pantonePlaceholder:'p. ej., PANTONE 186 C',pantoneHelp:'Cada línea tiene su propio color. Elige una muestra o introduce HEX / RGB. Los códigos Pantone son solo notas y no se convierten a valores oficiales.',workspace:'ESPACIO DE TRABAJO',undo:'Deshacer (próximamente)',redo:'Rehacer (próximamente)',zoomOut:'Alejar',zoomIn:'Acercar',fitCanvas:'Ajustar lienzo',emptyHint:'Haz clic en el lienzo para crear una estación y conectarla automáticamente a la línea activa.',finishLine:'Haz clic en una estación para iniciar un nuevo trazado continuo.',ready:'LISTO',autosaved:'GUARDADO LOCALMENTE',octilinear:'TRAZADO OCTILINEAL LISTO',snap:'AJUSTE',on:'ACTIVADO',off:'DESACTIVADO',vector:'VECTORIAL',inspector:'INSPECTOR',properties:'Propiedades',layers:'Capas',station:'ESTACIÓN',selected:'SELECCIONADO',stationName:'Nombre de la estación',positionX:'Posición X',positionY:'Posición Y',deleteStation:'Eliminar estación',railwayLine:'LÍNEA FERROVIARIA',lineName:'Nombre de la línea',lineColorLabel:'Color de línea',infrastructure:'Infraestructura',underground:'Subterráneo',ground:'Superficie',elevated:'Elevado',connectedStations:'Estaciones conectadas',deleteLine:'Eliminar línea',selection:'SELECCIÓN',nothingSelected:'Nada seleccionado',selectToInspect:'Selecciona una estación o un tramo en el lienzo para ver sus propiedades.',document:'DOCUMENTO',name:'Nombre',geometry:'Geometría',octilinearReady:'Diseño octilineal',canvas:'Lienzo',infinite:'Infinito',network:'RED',active:'ACTIVA',empty:'VACÍA',stations:'Estaciones',segments:'Tramos',createLine:'Crear línea ferroviaria',documentStructure:'ESTRUCTURA DEL DOCUMENTO',invalidProject:'No se puede leer el archivo. Comprueba que sea un archivo JSON de MetroLab.',zeroItems:'0 ELEMENTOS',autoSavedTitle:'Guardado localmente',appTitle:'MetroLab — Estudio de diseño ferroviario',stationPrefix:'Estación',linePrefix:'Línea',untitled:'Red sin título',layerTracks:'Vías ferroviarias',layerInfrastructure:'Infraestructura',layerStations:'Estaciones',layerLabels:'Nombres de estaciones',layerHelp:'Muestra u oculta cada capa del dibujo.'}
}


const authCopy: Record<Language, Record<string, string>> = {
en: {login:'Sign in to MetroLab',register:'Create your MetroLab account',username:'Username',usernameHint:'Your username',email:'Email address',password:'Password',passwordHint:'At least 8 characters',adult:'I confirm that I am at least 18 years old.',agree:'I have read and agree to the',terms:'Terms of Service',privacy:'Privacy Policy',local:'Use a unique password. MetroLab project files remain stored locally on your device.',wait:'Please wait…',forgot:'Forgot password? Send reset link',sending:'Sending reset link…',back:'Back',noAccount:"Don't have an account?",hasAccount:'Already have an account?',create:'Create one',or:'OR',setup:'Setup required: configure Supabase environment variables before authentication can be used.',consentError:'Please confirm that you are at least 18 and agree to the Terms of Service and Privacy Policy.',passwordError:'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number.',usernameError:'Username must be at least 2 characters.',registered:'Your registration request has been submitted. Check your email and complete verification before signing in.',authError:'Authentication failed. Please check your details and try again.',emailError:'Please enter your account email address first.',resetNotice:'If an account exists for that email, a password reset link will be sent. Please check your inbox.',resetError:'Unable to send the password reset email.',guest:'Guest',guestNote:'Guest mode · projects stay on this device',signOut:'Sign out'},
'zh-CN': {login:'登录 MetroLab',register:'创建 MetroLab 账户',username:'用户名',usernameHint:'请输入用户名',email:'电子邮箱',password:'密码',passwordHint:'至少 8 个字符',adult:'我确认自己已年满 18 周岁。',agree:'我已阅读并同意',terms:'服务条款',privacy:'隐私政策',local:'请使用独立密码。MetroLab 项目文件仅保存在你的设备本地。',wait:'请稍候…',forgot:'忘记密码？发送重置链接',sending:'正在发送重置链接…',back:'返回',noAccount:'还没有账户？',hasAccount:'已经有账户？',create:'立即注册',or:'或',setup:'需要配置：请先设置 Supabase 环境变量，之后才能使用账户功能。',consentError:'请确认你已年满 18 周岁，并同意服务条款和隐私政策。',passwordError:'密码至少 8 个字符，且必须包含大写字母、小写字母和数字。',usernameError:'用户名至少需要 2 个字符。',registered:'注册申请已提交。请检查邮箱并完成验证，然后登录。',authError:'认证失败，请检查填写的信息后重试。',emailError:'请先输入账户邮箱地址。',resetNotice:'如果该邮箱对应一个账户，我们会发送密码重置链接。请检查收件箱。',resetError:'无法发送密码重置邮件。',guest:'访客',guestNote:'访客模式 · 项目保存在此设备',signOut:'退出登录'},
'zh-TW': {login:'登入 MetroLab',register:'建立 MetroLab 帳戶',username:'使用者名稱',usernameHint:'請輸入使用者名稱',email:'電子郵件地址',password:'密碼',passwordHint:'至少 8 個字元',adult:'我確認自己已年滿 18 歲。',agree:'我已閱讀並同意',terms:'服務條款',privacy:'隱私權政策',local:'請使用專屬密碼。MetroLab 專案檔案僅儲存在你的裝置本機。',wait:'請稍候…',forgot:'忘記密碼？寄送重設連結',sending:'正在寄送重設連結…',back:'返回',noAccount:'還沒有帳戶？',hasAccount:'已經有帳戶？',create:'立即註冊',or:'或',setup:'需要設定：請先設定 Supabase 環境變數，才能使用帳戶功能。',consentError:'請確認你已年滿 18 歲，並同意服務條款及隱私權政策。',passwordError:'密碼至少 8 個字元，且必須包含大寫字母、小寫字母及數字。',usernameError:'使用者名稱至少需要 2 個字元。',registered:'註冊申請已送出。請查看電子郵件並完成驗證，再登入。',authError:'驗證失敗，請檢查輸入資料後再試一次。',emailError:'請先輸入帳戶電子郵件地址。',resetNotice:'若此電子郵件對應有效帳戶，我們會寄送密碼重設連結。請查看收件匣。',resetError:'無法寄送密碼重設郵件。',guest:'訪客',guestNote:'訪客模式 · 專案儲存在此裝置',signOut:'登出'},
fr: {login:'Se connecter à MetroLab',register:'Créer votre compte MetroLab',username:'Nom d’utilisateur',usernameHint:'Votre nom d’utilisateur',email:'Adresse e-mail',password:'Mot de passe',passwordHint:'8 caractères minimum',adult:'Je confirme avoir au moins 18 ans.',agree:'J’ai lu et j’accepte les',terms:'Conditions d’utilisation',privacy:'Politique de confidentialité',local:'Utilisez un mot de passe unique. Les projets MetroLab restent stockés localement sur votre appareil.',wait:'Veuillez patienter…',forgot:'Mot de passe oublié ? Envoyer un lien',sending:'Envoi du lien…',back:'Retour',noAccount:'Vous n’avez pas de compte ?',hasAccount:'Vous avez déjà un compte ?',create:'Créer un compte',or:'OU',setup:'Configuration requise : configurez les variables Supabase pour utiliser l’authentification.',consentError:'Confirmez que vous avez au moins 18 ans et acceptez les conditions et la politique de confidentialité.',passwordError:'Le mot de passe doit contenir 8 caractères, une majuscule, une minuscule et un chiffre.',usernameError:'Le nom d’utilisateur doit contenir au moins 2 caractères.',registered:'Inscription reçue. Consultez votre e-mail et confirmez votre adresse avant de vous connecter.',authError:'Échec de l’authentification. Vérifiez vos informations et réessayez.',emailError:'Saisissez d’abord votre adresse e-mail.',resetNotice:'Si un compte existe pour cette adresse, un lien de réinitialisation sera envoyé. Consultez votre boîte de réception.',resetError:'Impossible d’envoyer l’e-mail de réinitialisation.',guest:'Invité',guestNote:'Mode invité · projets enregistrés sur cet appareil',signOut:'Se déconnecter'},
ja: {login:'MetroLabにログイン',register:'MetroLabアカウントを作成',username:'ユーザー名',usernameHint:'ユーザー名を入力',email:'メールアドレス',password:'パスワード',passwordHint:'8文字以上',adult:'18歳以上であることを確認します。',agree:'以下を読み、同意します：',terms:'利用規約',privacy:'プライバシーポリシー',local:'他のサービスと異なるパスワードを使用してください。プロジェクトは端末内に保存されます。',wait:'お待ちください…',forgot:'パスワードをお忘れですか？再設定リンクを送信',sending:'再設定リンクを送信中…',back:'戻る',noAccount:'アカウントをお持ちでない場合',hasAccount:'すでにアカウントをお持ちですか？',create:'新規登録',or:'または',setup:'認証を利用するにはSupabase環境変数を設定してください。',consentError:'18歳以上であり、利用規約とプライバシーポリシーに同意することを確認してください。',passwordError:'パスワードは8文字以上で、大文字・小文字・数字を含めてください。',usernameError:'ユーザー名は2文字以上で入力してください。',registered:'登録を受け付けました。メールを確認し、認証後にログインしてください。',authError:'認証に失敗しました。入力内容を確認して再試行してください。',emailError:'先にメールアドレスを入力してください。',resetNotice:'該当するアカウントがある場合、再設定リンクを送信します。受信トレイを確認してください。',resetError:'再設定メールを送信できませんでした。',guest:'ゲスト',guestNote:'ゲストモード · プロジェクトは端末内に保存されます',signOut:'ログアウト'},
ko: {login:'MetroLab 로그인',register:'MetroLab 계정 만들기',username:'사용자 이름',usernameHint:'사용자 이름 입력',email:'이메일 주소',password:'비밀번호',passwordHint:'8자 이상',adult:'만 18세 이상임을 확인합니다.',agree:'다음 내용을 읽고 동의합니다:',terms:'서비스 약관',privacy:'개인정보 처리방침',local:'고유한 비밀번호를 사용하세요. 프로젝트 파일은 기기에 로컬로 저장됩니다.',wait:'잠시만 기다려 주세요…',forgot:'비밀번호를 잊으셨나요? 재설정 링크 보내기',sending:'재설정 링크 전송 중…',back:'뒤로',noAccount:'계정이 없으신가요?',hasAccount:'이미 계정이 있으신가요?',create:'계정 만들기',or:'또는',setup:'인증을 사용하려면 Supabase 환경 변수를 설정하세요.',consentError:'만 18세 이상이며 서비스 약관과 개인정보 처리방침에 동의하는지 확인하세요.',passwordError:'비밀번호는 8자 이상이며 대문자, 소문자, 숫자를 포함해야 합니다.',usernameError:'사용자 이름은 2자 이상이어야 합니다.',registered:'가입 요청이 접수되었습니다. 이메일을 확인하고 인증 후 로그인하세요.',authError:'인증에 실패했습니다. 입력 정보를 확인하고 다시 시도하세요.',emailError:'먼저 계정 이메일 주소를 입력하세요.',resetNotice:'해당 이메일의 계정이 있으면 재설정 링크를 보냅니다. 받은 편지함을 확인하세요.',resetError:'재설정 이메일을 보낼 수 없습니다.',guest:'게스트',guestNote:'게스트 모드 · 프로젝트는 이 기기에 저장됩니다',signOut:'로그아웃'},
es: {login:'Iniciar sesión en MetroLab',register:'Crear tu cuenta de MetroLab',username:'Nombre de usuario',usernameHint:'Tu nombre de usuario',email:'Correo electrónico',password:'Contraseña',passwordHint:'Al menos 8 caracteres',adult:'Confirmo que tengo al menos 18 años.',agree:'He leído y acepto los',terms:'Términos del servicio',privacy:'Política de privacidad',local:'Usa una contraseña exclusiva. Los proyectos se guardan localmente en tu dispositivo.',wait:'Espera…',forgot:'¿Olvidaste tu contraseña? Enviar enlace',sending:'Enviando enlace…',back:'Volver',noAccount:'¿No tienes una cuenta?',hasAccount:'¿Ya tienes una cuenta?',create:'Crear una',or:'O',setup:'Configura las variables de entorno de Supabase para usar la autenticación.',consentError:'Confirma que tienes al menos 18 años y aceptas los términos y la política de privacidad.',passwordError:'La contraseña debe tener al menos 8 caracteres e incluir mayúsculas, minúsculas y un número.',usernameError:'El nombre de usuario debe tener al menos 2 caracteres.',registered:'Registro recibido. Revisa tu correo y confirma tu dirección antes de iniciar sesión.',authError:'Error de autenticación. Comprueba tus datos e inténtalo de nuevo.',emailError:'Primero introduce el correo de tu cuenta.',resetNotice:'Si existe una cuenta con este correo, se enviará un enlace para restablecer la contraseña. Revisa tu bandeja de entrada.',resetError:'No se pudo enviar el correo para restablecer la contraseña.',guest:'Invitado',guestNote:'Modo invitado · los proyectos permanecen en este dispositivo',signOut:'Cerrar sesión'}
}

const STORAGE_KEY = 'metrolab-project-v1'
const defaultProject: Project = { name: 'Untitled Network', stations: [], lines: [] }
const palette = ['#E53935','#D81B60','#8E24AA','#5E35B1','#3949AB','#1E88E5','#039BE5','#00ACC1','#00897B','#43A047','#7CB342','#C0CA33','#FDD835','#FFB300','#FB8C00','#F4511E','#6D4C41','#757575','#546E7A','#111111']

const tools: { id: Tool; label: string; shortcut: string; icon: typeof MousePointer2 }[] = [
  { id: 'select', label: 'selectCreate', shortcut: 'V', icon: MousePointer2 },
  { id: 'pan', label: 'panCanvas', shortcut: 'H', icon: Hand },
]

export default function App() {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('metrolab-language')
    return languageOptions.some(option => option.code === saved) ? saved as Language : 'en'
  })
  const [showEntry, setShowEntry] = useState(true)
  const [authMode, setAuthMode] = useState<'welcome' | 'signin' | 'signup'>('welcome')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authUsername, setAuthUsername] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [adultConfirmed, setAdultConfirmed] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const accountName = String(session?.user.user_metadata?.username || session?.user.email?.split('@')[0] || 'Account')
  const entry = entryCopy[language]
  const t = (key: string) => translations[language][key] ?? translations.en[key] ?? key
  const a = (key: string) => authCopy[language][key] ?? authCopy.en[key] ?? key

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession))
    return () => listener.subscription.unsubscribe()
  }, [])

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthError(''); setAuthNotice('')
    if (!supabase) { setAuthError('Authentication is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your deployment environment.'); return }
    if (authMode === 'signup') {
      if (!adultConfirmed || !termsAccepted) { setAuthError('Confirm that you are at least 18 and accept the Terms of Service and Privacy Policy.'); return }
      if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).{8,}$/.test(authPassword)) { setAuthError('Password must be at least 8 characters and include uppercase, lowercase, and a number.'); return }
      if (authUsername.trim().length < 2) { setAuthError('Username must contain at least 2 characters.'); return }
    }
    setAuthBusy(true)
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword, options: { data: { username: authUsername.trim() } } })
        if (error) throw error
        if (data.session) { setSession(data.session); setShowEntry(false) }
        else { setAuthNotice('Registration received. Check your email and confirm your address before signing in.'); setAuthMode('signin'); setAuthPassword('') }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword })
        if (error) throw error
        setSession(data.session); setShowEntry(false)
      }
    } catch { setAuthError(a('authError')) }
    finally { setAuthBusy(false) }
  }
  const sendPasswordReset = async () => {
    setAuthError(''); setAuthNotice('')
    if (!supabase) { setAuthError('Authentication is not configured yet.'); return }
    if (!authEmail.trim()) { setAuthError('Enter your account email address first.'); return }
    setResetBusy(true)
    try {
      const redirectTo = window.location.origin
      const { error } = await supabase.auth.resetPasswordForEmail(authEmail.trim(), { redirectTo })
      if (error) throw error
      setAuthNotice('If an account exists for this email, a password reset link will be sent. Check your inbox.')
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to send the password reset email.')
    } finally {
      setResetBusy(false)
    }
  }
  const signOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) { setAuthError(error.message); return }
    setSession(null); setAccountMenuOpen(false); setShowEntry(true); setAuthMode('welcome')
  }
  const numberedName = (kind: "stationPrefix" | "linePrefix", number: number) => `${t(kind)} ${number}`
  const [activeTool, setActiveTool] = useState<Tool>('select')
  const [nextSegmentStyle, setNextSegmentStyle] = useState<SegmentStyle | null>('smart')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [customSettingsOpen, setCustomSettingsOpen] = useState(false)
  const stationClickTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [fontFamily, setFontFamily] = useState(() => localStorage.getItem('metrolab-font-family') || 'DM Sans')
  const [stationFontSize, setStationFontSize] = useState(() => Number(localStorage.getItem('metrolab-station-font-size')) || 12)
  const [trackWidth, setTrackWidth] = useState(() => Number(localStorage.getItem('metrolab-track-width')) || 6)
  const [canvasTheme, setCanvasTheme] = useState(() => localStorage.getItem('metrolab-canvas-theme') || 'black')
  const [activeLineId, setActiveLineId] = useState<string | null>(null)
  const [pantoneCode, setPantoneCode] = useState('')
  const [zoom, setZoom] = useState(1)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [fullscreenLinesOpen, setFullscreenLinesOpen] = useState(false)
  const [fullscreenInspectorOpen, setFullscreenInspectorOpen] = useState(false)
  const [snap, setSnap] = useState(true)
  const [project, setProject] = useState<Project>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Project | null
      if (!saved) return defaultProject
      const maxExisting = saved.stations.reduce((max, station) => {
        const match = station.name.match(/(?:Station|站点|車站|车站|駅|역|Estación|Station)\s+(\d+)$/i)
        return match ? Math.max(max, Number(match[1])) : max
      }, 0)
      return { ...saved, cornerRadius: saved.cornerRadius ?? 24, nextStationNumber: Math.max(saved.nextStationNumber || 1, maxExisting + 1) }
    } catch { return defaultProject }
  })
  const undoStack = useRef<Project[]>([])
  const redoStack = useRef<Project[]>([])
  const previousProject = useRef<Project | null>(null)
  const skipHistory = useRef(false)
  const [, refreshHistory] = useState(0)
  const [selectedStation, setSelectedStation] = useState<string | null>(null)
  const [selectedLine, setSelectedLine] = useState<string | null>(null)
  const [selectedSegment, setSelectedSegment] = useState<{ lineId: string; from: string; to: string; index?: number } | null>(null)
  const [multiStations, setMultiStations] = useState<string[]>([])
  const [multiSegments, setMultiSegments] = useState<Array<{ lineId: string; from: string; to: string; index: number }>>([])
  const [marquee, setMarquee] = useState<{ start: Point; current: Point } | null>(null)
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'layers'>('properties')
  const [visibleLayers, setVisibleLayers] = useState({ tracks: true, infrastructure: true, stations: true, labels: true })
  const [lineStart, setLineStart] = useState<string | null>(null)
  const [continuousDrawing, setContinuousDrawing] = useState(true)
  const [addStationMode, setAddStationMode] = useState(true)
  const continuousToggleRef = useRef<HTMLButtonElement>(null)
  const addStationToggleRef = useRef<HTMLButtonElement>(null)
  const modifierUsedWithOtherKey = useRef(false)
  const [newDrawingSession, setNewDrawingSession] = useState(true)
  const draggedStation = useRef(false)
  const [movingStationId, setMovingStationId] = useState<string | null>(null)
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 })
  const [dragging, setDragging] = useState<{ id: string; pointer: Point } | null>(null)
  const [panning, setPanning] = useState<{ pointer: Point; origin: Point } | null>(null)
  const [cursor, setCursor] = useState<Point>({ x: 0, y: 0 })
  const viewportRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project))
    if (skipHistory.current) { skipHistory.current = false; previousProject.current = project; refreshHistory(v => v + 1); return }
    if (previousProject.current && previousProject.current !== project) {
      undoStack.current.push(previousProject.current)
      if (undoStack.current.length > 100) undoStack.current.shift()
      redoStack.current = []
      refreshHistory(v => v + 1)
    }
    previousProject.current = project
  }, [project])
  useEffect(() => { localStorage.setItem('metrolab-language', language); document.documentElement.lang = language; document.title = t('appTitle') }, [language])
  useEffect(() => { localStorage.setItem('metrolab-font-family', fontFamily) }, [fontFamily])
  useEffect(() => { localStorage.setItem('metrolab-station-font-size', String(stationFontSize)) }, [stationFontSize])
  useEffect(() => { localStorage.setItem('metrolab-track-width', String(trackWidth)) }, [trackWidth])
  useEffect(() => { localStorage.setItem('metrolab-canvas-theme', canvasTheme) }, [canvasTheme])
  useEffect(() => {
    const sync = () => setIsFullscreen(document.fullscreenElement === viewportRef.current)
    document.addEventListener('fullscreenchange', sync)
    const viewport = viewportRef.current
    let previousWidth = viewport?.clientWidth ?? 0
    let previousHeight = viewport?.clientHeight ?? 0
    const observer = viewport ? new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      if (!rect) return
      const dx = rect.width - previousWidth, dy = rect.height - previousHeight
      previousWidth = rect.width; previousHeight = rect.height
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) setPan(v => ({ x: v.x + dx / 2, y: v.y + dy / 2 }))
    }) : null
    if (viewport) observer?.observe(viewport)
    return () => { document.removeEventListener('fullscreenchange', sync); observer?.disconnect() }
  }, [])
  useEffect(() => { if (project.name === 'Untitled Network' || Object.values(translations).some(locale => locale.untitled === project.name)) setProject(v => ({ ...v, name: t('untitled') })) }, [language])
  useEffect(() => { if (!project.lines.some(l => l.id === activeLineId)) setActiveLineId(project.lines[0]?.id ?? null) }, [project.lines, activeLineId])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const editing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement).isContentEditable
      if (e.key !== 'Meta' && e.key !== 'Control' && (e.metaKey || e.ctrlKey)) modifierUsedWithOtherKey.current = true
      if (!editing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redoProject(); else undoProject()
        return
      }
      if (!editing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redoProject(); return }
      if (!editing && selectedStation && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault()
        const step = snap ? 20 : (e.shiftKey ? 50 : 10)
        const delta = e.key === 'ArrowLeft' ? [-step,0] : e.key === 'ArrowRight' ? [step,0] : e.key === 'ArrowUp' ? [0,-step] : [0,step]
        updateStation(selectedStation, { x: (project.stations.find(s => s.id === selectedStation)?.x || 0) + delta[0], y: (project.stations.find(s => s.id === selectedStation)?.y || 0) + delta[1] })
        return
      }
      if (!editing && e.code === 'Space' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        setAddStationMode(v => !v)
        return
      }
      if (!editing && (e.key === 'Backspace' || e.key === 'Delete')) { e.preventDefault(); deleteSelection() }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Meta' || e.key === 'Control') {
        if (!modifierUsedWithOtherKey.current) {
          setContinuousDrawing(v => { const next = !v; setLineStart(null); setNewDrawingSession(next); return next })
        }
        modifierUsedWithOtherKey.current = false
      }
    }
    const onBlur = () => { modifierUsedWithOtherKey.current = false }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur) }
  }, [selectedStation, selectedLine, selectedSegment, multiSegments, project, snap])

  const worldPoint = (clientX: number, clientY: number): Point => {
    const rect = viewportRef.current!.getBoundingClientRect()
    return { x: (clientX - rect.left - pan.x) / zoom, y: (clientY - rect.top - pan.y) / zoom }
  }
  const snapPoint = (p: Point): Point => snap
    ? { x: Math.round(p.x / 20) * 20, y: Math.round(p.y / 20) * 20 } : p

  const undoProject = () => {
    const previous = undoStack.current.pop()
    if (!previous) return
    redoStack.current.push(project)
    skipHistory.current = true
    setProject(previous)
    refreshHistory(v => v + 1)
  }
  const redoProject = () => {
    const next = redoStack.current.pop()
    if (!next) return
    undoStack.current.push(project)
    skipHistory.current = true
    setProject(next)
    refreshHistory(v => v + 1)
  }
  const appendStationSegment = (fromId: string, toId: string, startsNewSession = false) => {
    let targetLineId = activeLineId, lines = project.lines
    if (!targetLineId || !lines.some(item => item.id === targetLineId)) {
      const created: RailwayLine = { id: crypto.randomUUID(), name: numberedName('linePrefix', lines.length + 1), color: palette[lines.length % palette.length], stations: [] }
      targetLineId = created.id; lines = [...lines, created]; setActiveLineId(created.id)
    }
    const line = lines.find(item => item.id === targetLineId)!
    const route = [...line.stations]
    const previousTail = route[route.length - 1]
    // A route with no stations must explicitly store BOTH endpoints of its first edge.
    // For an existing route, add a non-rendered break only when the new session starts
    // somewhere other than the old tail; never connect the old tail to the new origin.
    const needsDisconnectedStart = route.length > 0 && previousTail !== fromId
    if (route.length === 0 || needsDisconnectedStart) route.push(fromId)
    if (route[route.length - 1] !== toId) route.push(toId)
    const segmentStyles = { ...(line.segmentStyles || {}) }
    const segmentRouteBreaks = { ...(line.segmentRouteBreaks || {}) }
    const segmentRouteStarts = { ...(line.segmentRouteStarts || {}) }
    if (needsDisconnectedStart) segmentRouteBreaks[segmentKey(previousTail, fromId, route.length - 3)] = true
    // The first actual edge in this drawing session starts a fresh routing context.
    const newEdgeIndex = route.length - 2
    if (startsNewSession && newEdgeIndex >= 0) segmentRouteStarts[segmentKey(route[newEdgeIndex], route[newEdgeIndex + 1], newEdgeIndex)] = true
    for (let i = Math.max(1, line.stations.length); i < route.length; i++) {
      const key = segmentKey(route[i - 1], route[i], i - 1)
      if (!segmentRouteBreaks[key]) segmentStyles[key] = nextSegmentStyle ?? 'diagonal'
    }
    lines = lines.map(item => item.id === targetLineId ? { ...item, stations: route, segmentStyles, segmentRouteBreaks, segmentRouteStarts } : item)
    setProject(v => ({ ...v, lines })); setSelectedLine(targetLineId); setSelectedStation(null); setSelectedSegment(null)
  }
  const activateFreshLine = (lineId: string) => {
    setActiveLineId(lineId)
    setContinuousDrawing(true)
    setLineStart(null)
    setNewDrawingSession(true)
    setActiveTool('select')
    setSelectedLine(lineId)
    setSelectedStation(null)
    setSelectedSegment(null)
    setInspectorTab('properties')
  }
  const toggleStationService = (stationId: string) => {
    setProject(v => ({ ...v, stations: v.stations.map(item => item.id === stationId ? { ...item, inService: item.inService === false ? true : false } : item) }))
  }
  const toggleSegmentService = (lineId: string, fromId: string, toId: string, index: number) => {
    const key = segmentKey(fromId, toId, index)
    setProject(v => ({ ...v, lines: v.lines.map(item => item.id === lineId ? { ...item, segmentInService: { ...(item.segmentInService || {}), [key]: item.segmentInService?.[key] === false } } : item) }))
  }
  const insertStationOnSegment = (lineId: string, fromId: string, toId: string, index: number, point: Point) => {
    const route = project.lines.find(item => item.id === lineId)
    if (!route) return
    const stationNumber = project.nextStationNumber || 1
    const station: Station = { id: crypto.randomUUID(), x: point.x, y: point.y, name: numberedName('stationPrefix', stationNumber) }
    const oldKey = segmentKey(fromId, toId, index)
    const firstKey = segmentKey(fromId, station.id, index)
    const secondKey = segmentKey(station.id, toId, index + 1)
    const splitMap = <T,>(source?: Record<string, T>) => {
      const next = { ...(source || {}) }
      if (source && oldKey in source) { next[firstKey] = source[oldKey]; next[secondKey] = source[oldKey]; delete next[oldKey] }
      return next
    }
    const stations = [...route.stations]
    stations.splice(index + 1, 0, station.id)
    const segmentRouteStarts = { ...(route.segmentRouteStarts || {}) }
    if (segmentRouteStarts[oldKey]) { segmentRouteStarts[firstKey] = true; delete segmentRouteStarts[oldKey] }
    setProject(v => ({ ...v, nextStationNumber: stationNumber + 1, stations: [...v.stations, station], lines: v.lines.map(item => item.id !== lineId ? item : { ...item, stations, segmentInfrastructure: splitMap(item.segmentInfrastructure), segmentStyles: splitMap(item.segmentStyles), segmentReversed: splitMap(item.segmentReversed), segmentInService: splitMap(item.segmentInService), segmentRouteBreaks: splitMap(item.segmentRouteBreaks), segmentRouteStarts }) }))
    setSelectedStation(station.id); setSelectedLine(null); setSelectedSegment(null); setMultiSegments([]); setMultiStations([]); setInspectorTab('properties')
    if (continuousDrawing) { setLineStart(station.id); setNewDrawingSession(true) }
  }
  const addStation = (p: Point) => {
    const point = snapPoint(p), stationNumber = project.nextStationNumber || 1
    const station: Station = { id: crypto.randomUUID(), x: point.x, y: point.y, name: numberedName('stationPrefix', stationNumber) }
    setProject(v => ({ ...v, nextStationNumber: stationNumber + 1, stations: [...v.stations, station] }))
    if (continuousDrawing && lineStart) { appendStationSegment(lineStart, station.id, newDrawingSession); setNewDrawingSession(false) }
    setLineStart(station.id)
    setSelectedStation(station.id); setSelectedSegment(null); setInspectorTab('properties')
  }

  const segmentKey = (from: string, to: string, index?: number) => index === undefined ? `${from}::${to}` : `${from}::${to}::${index}`
  // Route one segment at a time. Smart mode follows the immediately preceding
  // segment in the current drawing run, while rejecting candidates that cross
  // already placed non-adjacent segments. Avoid global backtracking: it can
  // choose locally attractive paths that create loops and crossings elsewhere.
  const routeGeometries = (route: RailwayLine): Point[][] => {
    const count = Math.max(0, route.stations.length - 1)
    const candidates: Point[][][] = route.stations.slice(0, -1).map((fromId, index) => {
      const toId = route.stations[index + 1]
      const from = getStation(fromId), to = getStation(toId)
      if (!from || !to) return []
      const key = segmentKey(fromId, toId, index)
      if (route.segmentRouteBreaks?.[key]) return []
      const dx = to.x - from.x, dy = to.y - from.y
      const diagonal = Math.min(Math.abs(dx), Math.abs(dy))
      const diagonalCandidates: Point[][] = [
        [from, { x: from.x + Math.sign(dx) * diagonal, y: from.y + Math.sign(dy) * diagonal }, to],
        [from, { x: to.x - Math.sign(dx) * diagonal, y: from.y }, to],
        [from, { x: from.x, y: to.y - Math.sign(dy) * diagonal }, to],
      ]
      const orthogonalCandidates: Point[][] = [
        [from, { x: to.x, y: from.y }, to],
        [from, { x: from.x, y: to.y }, to],
      ]
      const style = route.segmentStyles?.[key] ?? 'diagonal'
      const raw = style === 'smart' ? [...diagonalCandidates, ...orthogonalCandidates] : style === 'orthogonal' ? orthogonalCandidates : diagonalCandidates
      if (route.segmentReversed?.[key]) raw.reverse()
      const unique: Point[][] = []
      for (const points of raw) {
        const compact = points.filter((point, i) => i === 0 || Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y) > 0.001)
        if (compact.length >= 2 && !unique.some(existing => existing.length === compact.length && existing.every((point, i) => Math.hypot(point.x - compact[i].x, point.y - compact[i].y) < 0.001))) unique.push(compact)
      }
      return unique.length ? unique : [[from, to]]
    })
    const result: Point[][] = Array.from({ length: count }, (_, i) => candidates[i][0] || [])
    const direction = (points: Point[], atStart: boolean) => {
      const a = atStart ? points[0] : points[points.length - 2]
      const b = atStart ? points[1] : points[points.length - 1]
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
      return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    }
    const turnCost = (arrive: Point[], depart: Point[]) => {
      const incoming = direction(arrive, false), outgoing = direction(depart, true)
      const alignment = incoming.x * outgoing.x + incoming.y * outgoing.y
      return (1 - alignment) + (alignment < -0.25 ? 1.5 : 0)
    }
    let run: number[] = []
    const solveRun = () => {
      if (!run.length) return
      const costs: number[][] = [candidates[run[0]].map((_, i) => i * 0.000001)]
      const parents: number[][] = []
      for (let local = 1; local < run.length; local++) {
        const prevIndex = run[local - 1], currentIndex = run[local]
        const nextCosts: number[] = [], previousParents: number[] = []
        candidates[currentIndex].forEach((candidate, candidateIndex) => {
          let best = Number.POSITIVE_INFINITY, parent = 0
          candidates[prevIndex].forEach((previous, previousIndex) => {
            const score = costs[local - 1][previousIndex] + turnCost(previous, candidate) + candidateIndex * 0.000001
            if (score < best) { best = score; parent = previousIndex }
          })
          nextCosts.push(best); previousParents.push(parent)
        })
        costs.push(nextCosts); parents.push(previousParents)
      }
      let choice = costs[costs.length - 1].indexOf(Math.min(...costs[costs.length - 1]))
      const selected = Array(run.length).fill(0)
      selected[run.length - 1] = choice
      for (let local = run.length - 1; local > 0; local--) {
        choice = parents[local - 1][choice]
        selected[local - 1] = choice
      }
      run.forEach((segmentIndex, local) => { result[segmentIndex] = candidates[segmentIndex][selected[local]] })
      run = []
    }
    for (let index = 0; index < count; index++) {
      const fromId = route.stations[index], toId = route.stations[index + 1]
      const key = segmentKey(fromId, toId, index)
      const isBreak = !!route.segmentRouteBreaks?.[key]
      const startsNewRun = !!route.segmentRouteStarts?.[key]
      if (isBreak) { solveRun(); result[index] = candidates[index][0] || []; continue }
      if (startsNewRun) solveRun()
      if (!candidates[index].length) { solveRun(); continue }
      run.push(index)
    }
    solveRun()
    return result
  }
  const handleStationClick = (id: string) => {
    if (!continuousDrawing) {
      // The first station click after pausing resumes drawing and establishes a fresh origin.
      setContinuousDrawing(true); setLineStart(id); setNewDrawingSession(true)
      setSelectedStation(id); setSelectedLine(null); setSelectedSegment(null); setInspectorTab('properties'); return
    }
    if (!lineStart) { setLineStart(id); setNewDrawingSession(true); setSelectedStation(id); setSelectedSegment(null); setInspectorTab('properties'); return }
    if (lineStart !== id) { appendStationSegment(lineStart, id, newDrawingSession); setNewDrawingSession(false) }
    setLineStart(id); setSelectedStation(id); setSelectedSegment(null); setInspectorTab('properties')
  }
  const queueStationClick = (id: string) => {
    if (stationClickTimer.current) {
      clearTimeout(stationClickTimer.current)
      stationClickTimer.current = null
      return
    }
    stationClickTimer.current = setTimeout(() => {
      stationClickTimer.current = null
      handleStationClick(id)
    }, 240)
  }
  const handleStationDoubleClick = (id: string) => {
    if (stationClickTimer.current) clearTimeout(stationClickTimer.current)
    stationClickTimer.current = null
    setSelectedStation(id); setSelectedLine(null); setSelectedSegment(null); setMovingStationId(id); setInspectorTab('properties')
  }
  useEffect(() => () => { if (stationClickTimer.current) clearTimeout(stationClickTimer.current) }, [])

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.shiftKey && e.button === 0 && (e.target === e.currentTarget || e.target instanceof SVGSVGElement)) {
      const point = worldPoint(e.clientX, e.clientY)
      setMarquee({ start: point, current: point }); setPanning(null); setDragging(null)
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (activeTool === 'pan' || e.button === 1) {
      setPanning({ pointer: { x: e.clientX, y: e.clientY }, origin: pan }); e.currentTarget.setPointerCapture(e.pointerId)
    } else if ((e.target === e.currentTarget || e.target instanceof SVGSVGElement) && activeTool === 'select') {
      const point = snapPoint(worldPoint(e.clientX, e.clientY))
      if (movingStationId) {
        updateStation(movingStationId, { x: point.x, y: point.y })
        setMovingStationId(null)
      } else if (addStationMode) addStation(point)
      else { setSelectedStation(null); setSelectedSegment(null); setSelectedLine(null); setLineStart(null) }
    }
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = worldPoint(e.clientX, e.clientY); setCursor(p)
    if (marquee) { setMarquee({ ...marquee, current: p }); return }
    if (dragging) {
      draggedStation.current = true
      const pos = snapPoint(p)
      setProject(v => ({ ...v, stations: v.stations.map(s => s.id === dragging.id ? { ...s, x: pos.x, y: pos.y } : s) }))
    }
    if (panning) setPan({ x: panning.origin.x + e.clientX - panning.pointer.x, y: panning.origin.y + e.clientY - panning.pointer.y })
  }
  const finishPointer = () => {
    if (marquee) {
      const left = Math.min(marquee.start.x, marquee.current.x), right = Math.max(marquee.start.x, marquee.current.x)
      const top = Math.min(marquee.start.y, marquee.current.y), bottom = Math.max(marquee.start.y, marquee.current.y)
      const inside = (p: Point) => p.x >= left && p.x <= right && p.y >= top && p.y <= bottom
      const segments: Array<{ lineId: string; from: string; to: string; index: number }> = []
      project.lines.forEach(route => route.stations.slice(1).forEach((to, index) => {
        const from = route.stations[index], a = project.stations.find(item => item.id === from), b = project.stations.find(item => item.id === to)
        if (a && b && inside(a) && inside(b)) segments.push({ lineId: route.id, from, to, index })
      }))
      setMultiStations([]); setMultiSegments(segments)
      setSelectedStation(null); setSelectedLine(null); setSelectedSegment(null); setInspectorTab('properties')
      setMarquee(null)
    }
    if (dragging) {
      const moved = project.stations.find(item => item.id === dragging.id)
      if (moved) {
        const matches: Array<{ lineId: string; index: number; from: string; to: string; point: Point; distance: number }> = []
        project.lines.forEach(route => {
          const geometries = routeGeometries(route)
          route.stations.slice(1).forEach((to, index) => {
            const from = route.stations[index]
            if (from === dragging.id || to === dragging.id) return
            const key = segmentKey(from, to, index)
            if (route.segmentRouteBreaks?.[key]) return
            const points = geometries[index] || []
            for (let i = 1; i < points.length; i++) {
              const a = points[i - 1], b = points[i]
              const dx = b.x - a.x, dy = b.y - a.y
              const length2 = dx * dx + dy * dy
              const t = length2 ? Math.max(0, Math.min(1, ((moved.x - a.x) * dx + (moved.y - a.y) * dy) / length2)) : 0
              const point = { x: a.x + t * dx, y: a.y + t * dy }
              const distance = Math.hypot(moved.x - point.x, moved.y - point.y)
              if (distance <= 14) matches.push({ lineId: route.id, index, from, to, point, distance })
            }
          })
        })
        const match = matches.sort((a, b) => a.distance - b.distance)[0]
        if (match) {
          const route = project.lines.find(item => item.id === match.lineId)!
          const oldKey = segmentKey(match.from, match.to, match.index)
          const firstKey = segmentKey(match.from, dragging.id, match.index)
          const secondKey = segmentKey(dragging.id, match.to, match.index + 1)
          const splitMap = <T,>(source?: Record<string, T>) => {
            const next = { ...(source || {}) }
            if (source && oldKey in source) {
              next[firstKey] = source[oldKey]
              next[secondKey] = source[oldKey]
              delete next[oldKey]
            }
            return next
          }
          const stations = [...route.stations]
          stations.splice(match.index + 1, 0, dragging.id)
          const segmentRouteStarts = { ...(route.segmentRouteStarts || {}) }
          if (segmentRouteStarts[oldKey]) {
            segmentRouteStarts[firstKey] = true
            delete segmentRouteStarts[oldKey]
          }
          setProject(v => ({
            ...v,
            stations: v.stations.map(item => item.id === dragging.id ? { ...item, x: match.point.x, y: match.point.y } : item),
            lines: v.lines.map(item => item.id !== match.lineId ? item : {
              ...item,
              stations,
              segmentInfrastructure: splitMap(item.segmentInfrastructure),
              segmentStyles: splitMap(item.segmentStyles),
              segmentReversed: splitMap(item.segmentReversed),
              segmentInService: splitMap(item.segmentInService),
              segmentRouteBreaks: splitMap(item.segmentRouteBreaks),
              segmentRouteStarts,
            }),
          }))
          setSelectedStation(dragging.id); setSelectedLine(null); setSelectedSegment(null); setInspectorTab('properties')
        }
      }
      setMovingStationId(null)
    }
    setDragging(null); setPanning(null)
  }

  const updateStation = (id: string, patch: Partial<Station>) =>
    setProject(v => ({ ...v, stations: v.stations.map(s => s.id === id ? { ...s, ...patch } : s) }))
  const updateLine = (id: string, patch: Partial<RailwayLine>) =>
    setProject(v => ({ ...v, lines: v.lines.map(l => l.id === id ? { ...l, ...patch } : l) }))
  const updateSegmentStyle = (lineId: string, from: string, to: string, index: number, style: SegmentStyle) =>
    setProject(v => ({ ...v, lines: v.lines.map(l => l.id === lineId ? { ...l, segmentStyles: { ...(l.segmentStyles || {}), [segmentKey(from, to, index)]: style } } : l) }))
  const toggleSegmentReverse = (lineId: string, from: string, to: string, index: number) =>
    setProject(v => ({ ...v, lines: v.lines.map(l => { if (l.id !== lineId) return l; const key = segmentKey(from, to, index); return { ...l, segmentReversed: { ...(l.segmentReversed || {}), [key]: !l.segmentReversed?.[key] } } }) }))
  const updateSegmentInfrastructure = (lineId: string, from: string, to: string, infrastructure: Infrastructure, index?: number) =>
    setProject(v => ({ ...v, lines: v.lines.map(l => l.id === lineId ? { ...l, segmentInfrastructure: { ...(l.segmentInfrastructure || {}), [segmentKey(from, to, index)]: infrastructure } } : l) }))
  const applyInfrastructureToSelection = (infrastructure: Infrastructure) => {
    const selected = new Set(multiSegments.map(item => item.lineId + ':' + item.index))
    setProject(v => ({ ...v, lines: v.lines.map(route => {
      const next = { ...(route.segmentInfrastructure || {}) }
      route.stations.slice(1).forEach((to, index) => { if (selected.has(route.id + ':' + index)) next[segmentKey(route.stations[index], to, index)] = infrastructure })
      return { ...route, segmentInfrastructure: next }
    }) }))
  }
  const applyStyleToSelection = (style: SegmentStyle) => {
    const selected = new Set(multiSegments.map(item => item.lineId + ':' + item.index))
    setProject(v => ({ ...v, lines: v.lines.map(route => {
      const next = { ...(route.segmentStyles || {}) }
      route.stations.slice(1).forEach((to, index) => { if (selected.has(route.id + ':' + index)) next[segmentKey(route.stations[index], to, index)] = style })
      return { ...route, segmentStyles: next }
    }) }))
  }
  const toggleReverseForSelection = () => {
    const selected = new Set(multiSegments.map(item => item.lineId + ':' + item.index))
    setProject(v => ({ ...v, lines: v.lines.map(route => {
      const next = { ...(route.segmentReversed || {}) }
      route.stations.slice(1).forEach((to, index) => { if (selected.has(route.id + ':' + index)) { const key = segmentKey(route.stations[index], to, index); next[key] = !next[key] } })
      return { ...route, segmentReversed: next }
    }) }))
  }
  const getEffectiveSegmentStyle = (item: {lineId:string;from:string;to:string;index:number}): 'diagonal' | 'orthogonal' => {
    const route = project.lines.find(l => l.id === item.lineId)
    const stored = route?.segmentStyles?.[segmentKey(item.from,item.to,item.index)] || 'diagonal'
    if (stored !== 'smart') return stored
    const points = route ? routeGeometries(route)[item.index] || [] : []
    return points.slice(1,-1).some((point,i) => {
      const prev=points[i], next=points[i+2]
      if(!prev||!next) return false
      const ax=point.x-prev.x, ay=point.y-prev.y, bx=next.x-point.x, by=next.y-point.y
      return Math.abs(ax*bx+ay*by)<0.001*Math.max(1,Math.hypot(ax,ay)*Math.hypot(bx,by))
    }) ? 'orthogonal' : 'diagonal'
  }
  const deleteSelection = () => {
    if (selectedStation) {
      setProject(v => ({ ...v, stations: v.stations.filter(s => s.id !== selectedStation), lines: v.lines.map(l => ({ ...l, stations: l.stations.filter(id => id !== selectedStation) })) }))
      setSelectedStation(null); setSelectedLine(null); setSelectedSegment(null)
    } else if (selectedSegment) {
      const target = project.lines.find(l => l.id === selectedSegment.lineId)
      if (target) {
        const index = selectedSegment.index ?? target.stations.findIndex((id, i) => i > 0 && target.stations[i - 1] === selectedSegment.from && id === selectedSegment.to)
        if (index >= 0) {
          const makePart = (stations: string[], originalStart: number, id: string, name: string): RailwayLine => {
            const segmentInfrastructure: Record<string, Infrastructure> = {}
            const segmentStyles: Record<string, SegmentStyle> = {}
            const segmentReversed: Record<string, boolean> = {}
            const segmentRouteBreaks: Record<string, boolean> = {}
            const segmentRouteStarts: Record<string, boolean> = {}
            stations.slice(1).forEach((to, localIndex) => {
              const originalIndex = originalStart + localIndex
              const from = target.stations[originalIndex]
              const oldKey = segmentKey(from, to, originalIndex)
              const newKey = segmentKey(from, to, localIndex)
              const infra = target.segmentInfrastructure?.[oldKey]
              const style = target.segmentStyles?.[oldKey]
              const reversed = target.segmentReversed?.[oldKey]
              const routeBreak = target.segmentRouteBreaks?.[oldKey]
              const routeStart = target.segmentRouteStarts?.[oldKey]
              if (infra) segmentInfrastructure[newKey] = infra
              if (style) segmentStyles[newKey] = style
              if (reversed) segmentReversed[newKey] = true
              if (routeBreak) segmentRouteBreaks[newKey] = true
              if (routeStart) segmentRouteStarts[newKey] = true
            })
            return { ...target, id, name, stations, segmentInfrastructure, segmentStyles, segmentReversed, segmentRouteBreaks, segmentRouteStarts }
          }
          const left = target.stations.slice(0, index + 1)
          const right = target.stations.slice(index + 1)
          setProject(v => ({ ...v, lines: v.lines.flatMap(l => l.id !== target.id ? [l] : left.length < 2 ? [makePart(right, index + 1, target.id, target.name)] : right.length < 2 ? [makePart(left, 0, target.id, target.name)] : [makePart(left, 0, target.id, target.name), makePart(right, index + 1, crypto.randomUUID(), target.name + ' 2')]) }))
        }
      }
      setSelectedSegment(null); setSelectedLine(null)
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
      } catch { alert(t('invalidProject')) }
    }
    reader.readAsText(file)
  }

  const station = project.stations.find(s => s.id === selectedStation)
  const line = project.lines.find(l => l.id === selectedLine)
  const segmentLine = selectedSegment ? project.lines.find(l => l.id === selectedSegment.lineId) : undefined
  const segmentInfrastructure = selectedSegment && segmentLine ? (segmentLine.segmentInfrastructure?.[segmentKey(selectedSegment.from, selectedSegment.to, selectedSegment.index)] || segmentLine.segmentInfrastructure?.[segmentKey(selectedSegment.from, selectedSegment.to)] || segmentLine.infrastructure || 'underground') : 'underground'
  const selectedSegmentKey = selectedSegment ? segmentKey(selectedSegment.from, selectedSegment.to, selectedSegment.index) : ''
  const selectedStoredStyle = selectedSegment && segmentLine ? segmentLine.segmentStyles?.[selectedSegmentKey] || 'diagonal' : 'diagonal'
  const getStation = (id: string) => project.stations.find(s => s.id === id)
  const selectedGeometry = selectedSegment && segmentLine ? routeGeometries(segmentLine)[selectedSegment.index ?? 0] || [] : []
  const selectedIsOrthogonal = selectedGeometry.slice(1,-1).some((point, i) => {
    const prev = selectedGeometry[i], next = selectedGeometry[i + 2]
    if (!prev || !next) return false
    const ax = point.x - prev.x, ay = point.y - prev.y, bx = next.x - point.x, by = next.y - point.y
    return Math.abs(ax * bx + ay * by) < 0.001 * Math.max(1, Math.hypot(ax,ay) * Math.hypot(bx,by))
  })
  const selectedSegmentStyle: SegmentStyle = selectedStoredStyle === 'smart' ? (selectedIsOrthogonal ? 'orthogonal' : 'diagonal') : selectedStoredStyle
  const toggleCanvasFullscreen = async () => { if (!viewportRef.current) return; try { if (document.fullscreenElement === viewportRef.current) await document.exitFullscreen(); else await viewportRef.current.requestFullscreen() } catch { /* Fullscreen may be unavailable in embedded contexts. */ } }
  const fitCanvas = () => {
    if (!project.stations.length || !viewportRef.current) { setPan({ x: 0, y: 0 }); setZoom(1); return }
    const xs = project.stations.map(s => s.x), ys = project.stations.map(s => s.y)
    const w = Math.max(...xs) - Math.min(...xs) + 180, h = Math.max(...ys) - Math.min(...ys) + 180
    const z = Math.min(1.5, (viewportRef.current.clientWidth - 100) / w, (viewportRef.current.clientHeight - 100) / h)
    setZoom(Math.max(.25, z)); setPan({ x: viewportRef.current.clientWidth / 2 - ((Math.min(...xs) + Math.max(...xs)) / 2) * z, y: viewportRef.current.clientHeight / 2 - ((Math.min(...ys) + Math.max(...ys)) / 2) * z })
  }

  if (showEntry) return (
    <main className="entry-screen">
      <div className="entry-language">
        <label htmlFor="entry-language-select">{entry.language}</label>
        <select id="entry-language-select" value={language} onChange={e => setLanguage(e.target.value as Language)}>
          {languageOptions.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
        </select>
      </div>
      <section className="entry-card auth-card">
        <div className="entry-mark"><Route size={27} strokeWidth={2.2} /></div>
        <div className="entry-eyebrow">{entry.eyebrow}</div>
        <h1>{entry.title}</h1>
        <p>{entry.subtitle}</p>
        {authMode === 'welcome' ? <div className="entry-actions">
          <button className="entry-primary" type="button" onClick={() => { setAuthMode('signin'); setAuthError(''); setAuthNotice('') }}>{entry.signIn}</button>
          <button className="entry-secondary" type="button" onClick={() => { setAuthMode('signup'); setAuthError(''); setAuthNotice('') }}>{entry.createAccount}</button>
          <div className="entry-divider"><span>{a('or')}</span></div>
          <button className="entry-guest" type="button" onClick={() => setShowEntry(false)}>{entry.guest}<ChevronRight size={17} /></button>
        </div> : <form className="auth-form" onSubmit={submitAuth}>
          <h2>{authMode === 'signin' ? a('login') : a('register')}</h2>
          {authMode === 'signup' && <label>{a('username')}<input required minLength={2} maxLength={32} autoComplete="nickname" value={authUsername} onChange={e => setAuthUsername(e.target.value)} placeholder={a('usernameHint')} /></label>}
          <label>{a('email')}<input required type="email" autoComplete="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="you@example.com" /></label>
          <label>{a('password')}<input required type="password" autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder={authMode === 'signup' ? a('passwordHint') : a('password')} /></label>
          {authMode === 'signup' && <div className="auth-consent">
            <label className="auth-check"><input type="checkbox" checked={adultConfirmed} onChange={e => setAdultConfirmed(e.target.checked)} /> {a('adult')}</label>
            <label className="auth-check"><input type="checkbox" checked={termsAccepted} onChange={e => setTermsAccepted(e.target.checked)} /> {a('agree')} <a href="./terms.html" target="_blank" rel="noreferrer">{a('terms')}</a> · <a href="./privacy.html" target="_blank" rel="noreferrer">{a('privacy')}</a>.</label>
            <p className="auth-footnote">{a('local')}</p>
          </div>}
          {authError && <div className="auth-message error" role="alert">{authError}</div>}
          {authNotice && <div className="auth-message success" role="status">{authNotice}</div>}
          <button className="entry-primary" type="submit" disabled={authBusy || (authMode === 'signup' && (!adultConfirmed || !termsAccepted))}>{authBusy ? a('wait') : authMode === 'signin' ? entry.signIn : entry.createAccount}</button>
          {authMode === 'signin' && <button className="auth-back" type="button" disabled={resetBusy} onClick={sendPasswordReset}>{resetBusy ? a('sending') : a('forgot')}</button>}
          <button className="auth-back" type="button" onClick={() => { setAuthMode('welcome'); setAuthError(''); setAuthNotice('') }}>{a('back')}</button>
          <div className="auth-switch">{authMode === 'signin' ? a('noAccount') : a('hasAccount')} <button type="button" onClick={() => { setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); setAuthError(''); setAuthNotice('') }}>{authMode === 'signin' ? a('create') : entry.signIn}</button></div>
        </form>}
        {!supabase && <div className="auth-message error">{a('setup')}</div>}
      </section>
      <div className="entry-brand">METROLAB <span>STUDIO</span></div>
    </main>
  )
  return (
    <main className="studio" style={{fontFamily}}>
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Route size={19} strokeWidth={2.4} /></div><span>METRO<span className="brand-light">LAB</span></span><span className="version">STUDIO</span></div>
        <div className="project-name"><input aria-label="Project name" value={project.name} onChange={e => setProject(v => ({ ...v, name: e.target.value }))} onFocus={e => e.currentTarget.select()} spellCheck={false} /><span className="saved-dot" title={t("autoSavedTitle")} /></div>
        <div className="top-actions">
          <div className="account-control"><button className="account-button" onClick={() => setAccountMenuOpen(v => !v)}>{session ? accountName : a('guest')} <ChevronDown size={13}/></button>{accountMenuOpen && <div className="account-menu">{session ? <><div className="account-email">{session.user.email}</div><button onClick={signOut}>{a('signOut')}</button></> : <><div className="account-email">{a('guestNote')}</div><button onClick={() => { setShowEntry(true); setAuthMode("signin"); setAccountMenuOpen(false) }}>Sign in</button><button onClick={() => { setShowEntry(true); setAuthMode("signup"); setAccountMenuOpen(false) }}>Create account</button></>}</div>}</div>
          <button className="icon-button" title={t('importProject')} onClick={() => fileRef.current?.click()}><FolderOpen size={16} /></button>
          <button className="icon-button" title={t('exportProjectJson')} onClick={exportProject}><Save size={16} /></button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => importProject(e.target.files?.[0])} />
          <span className="top-divider" />
          <button className="text-button" onClick={exportSvg}>{t('exportSvg')}</button>
          <button className="text-button" onClick={fitCanvas}>{t('fitView')}</button>
          <button className="publish-button" onClick={() => { if (confirm(t('confirmNew'))) { setProject(defaultProject); setSelectedStation(null); setSelectedLine(null); setLineStart(null); setPan({ x: 0, y: 0 }); setZoom(1) } }}><Plus size={15} /> {t('newProject')}</button>
        </div>
      </header>
      <section className="workspace">
        <aside className="tool-rail">
          <div className="rail-label">{t('tools')}</div>
          <label className="language-label" htmlFor="metrolab-language">{t('language')}</label>
          <select id="metrolab-language" className="language-select" value={language} onChange={e => setLanguage(e.target.value as Language)}>
            {languageOptions.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
          </select>
          {tools.map(({ id, label, shortcut, icon: Icon }) => <button key={id} className={`tool-button ${activeTool === id ? 'active' : ''}`} onClick={() => { setActiveTool(id); setLineStart(null) }} title={`${t(label)} (${shortcut})`}><Icon size={19} /><span>{t(label)}</span><kbd>{shortcut}</kbd></button>)}
          <button ref={addStationToggleRef} className={`tool-button add-station-toggle ${addStationMode ? 'active' : ''}`} onClick={() => setAddStationMode(v => !v)} title={t('addStation')} aria-pressed={addStationMode}><Plus size={18}/><span>{t('addStation')}</span><kbd>Space</kbd></button>
          <button ref={continuousToggleRef} className={`tool-button continuous-drawing-toggle ${continuousDrawing ? 'active' : ''}`} onClick={() => { setContinuousDrawing(v => !v); setLineStart(null); setNewDrawingSession(!continuousDrawing) }} title={t('continuousDrawing')} aria-pressed={continuousDrawing}><Route size={18}/><span>{t('continuousDrawing')}</span><kbd>⌘ / Ctrl</kbd></button>
          <button className={`tool-button segment-style-toggle ${nextSegmentStyle === 'smart' ? 'active' : ''}`} onClick={() => setNextSegmentStyle(v => v === 'smart' ? null : 'smart')} title={t('smartSegment')} aria-pressed={nextSegmentStyle === 'smart'}><Route size={18}/><span>{t('smartSegment')}</span></button>
          {nextSegmentStyle !== 'smart' && <button className="tool-button segment-style-toggle active" onClick={() => setNextSegmentStyle(v => v === 'diagonal' ? 'orthogonal' : 'diagonal')} title={t(nextSegmentStyle === 'diagonal' ? 'diagonalSegment' : 'orthogonalSegment')} aria-pressed="true"><Route size={18}/><span>{t(nextSegmentStyle === 'diagonal' ? 'diagonalSegment' : 'orthogonalSegment')}</span></button>}
          <div className="rail-separator" />
          <button className={`tool-button ${settingsOpen?'active':''}`} onClick={()=>setSettingsOpen(v=>!v)} title={t('settings')}><Settings2 size={18}/><span>{t('settings')}</span><ChevronDown size={13} className={settingsOpen?'rail-chevron open':''}/></button>
          {settingsOpen && <div className="settings-inline"><button className={`settings-module ${customSettingsOpen?'expanded':''}`} onClick={()=>setCustomSettingsOpen(v=>!v)}><span>{t('customize')}</span><ChevronDown size={14}/></button>{customSettingsOpen&&<div className="settings-custom-content"><label className="field-label">{t('cornerRadius')}</label><div className="settings-range"><input type="range" min="0" max="80" value={project.cornerRadius??24} onChange={e=>setProject(v=>({...v,cornerRadius:Number(e.target.value)}))}/><output>{project.cornerRadius??24}</output></div><label className="field-label">{t('fontFamily')}</label><select className="settings-select" value={fontFamily} onChange={e=>setFontFamily(e.target.value)}><option>DM Sans</option><option>Inter</option><option>IBM Plex Sans</option><option>Noto Sans</option><option>Arial</option></select><label className="field-label">{t('stationFontSize')} · {stationFontSize}px</label><input className="settings-slider" type="range" min="8" max="24" value={stationFontSize} onChange={e=>setStationFontSize(Number(e.target.value))}/><label className="field-label">{t('trackWidth')} · {trackWidth}px</label><input className="settings-slider" type="range" min="2" max="12" step="0.5" value={trackWidth} onChange={e=>setTrackWidth(Number(e.target.value))}/><label className="field-label">{t('canvasColor')}</label><select className="settings-select" value={canvasTheme} onChange={e=>setCanvasTheme(e.target.value)}><option value="black">{t('black')}</option><option value="blue">{t('deepBlue')}</option><option value="white">{t('white')}</option><option value="beige">{t('beige')}</option></select></div>}</div>}
          <div className="rail-hint">{t('doubleClickStationToEdit')}</div>
          <div className="rail-hint">{t('spaceToPauseDrawing')}</div>
          <div className="rail-bottom">
            <button className={`tool-button compact ${snap ? 'active-soft' : ''}`} onClick={() => setSnap(!snap)} title={t('toggleSnap')}><Magnet size={18} /><span>{t('snapGrid')}</span></button>
            <button className="tool-button compact" onClick={exportProject}><Download size={18} /><span>{t('exportJson')}</span></button>
          </div>
        </aside>
        <aside className={`line-drawer ${drawerOpen ? 'open' : 'closed'}`}>
          <button className="drawer-toggle" onClick={() => setDrawerOpen(v => !v)} title={t('toggleLines')}>{drawerOpen ? <>{t('collapse')} <ChevronDown size={13}/></> : <>{t('lines')} <ChevronRight size={15}/></>}</button>
          {drawerOpen && <div className="drawer-content">
            <div className="drawer-title">{t('lines')}</div>
            <button className="drawer-create" onClick={() => { const item: RailwayLine = { id: crypto.randomUUID(), name: numberedName('linePrefix', project.lines.length + 1), color: palette[project.lines.length % palette.length], stations: [] }; setProject(v => ({...v,lines:[...v.lines,item]})); activateFreshLine(item.id) }}><Plus size={14}/> {t('newLine')}</button>
            <div className="drawer-line-list">{project.lines.map(item => <div key={item.id} className={`drawer-line ${activeLineId === item.id ? 'chosen' : ''}`}><button className="drawer-line-select" onClick={() => { setSelectedLine(item.id); setSelectedStation(null); setActiveLineId(item.id); setActiveTool('select') }}><span className="drawer-swatch" style={{background:item.color}}/><span>{item.name}</span><small>{item.stations.length}</small></button></div>)}</div>
            {line && <div className="drawer-color-editor">
              <label className="field-label">{t('lineColor')} · {line.name}</label>
              <div className="recommended-colors">{palette.map(c => <button key={c} className={line.color.toLowerCase() === c.toLowerCase() ? 'chosen' : ''} style={{background:c}} title={c} onClick={() => updateLine(line.id,{color:c})}/>)}</div>
              <label className="field-label">{t('customColor')}</label>
              <div className="custom-color-row"><input type="color" value={line.color} onChange={e => updateLine(line.id,{color:e.target.value})}/><input value={line.color} aria-label={t('hexColor')} onChange={e => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && updateLine(line.id,{color:e.target.value})}/></div>
              <div className="rgb-controls">{[0,1,2].map((channel) => <label key={channel}>{['R','G','B'][channel]}<input type="number" min="0" max="255" value={parseInt(line.color.slice(1+channel*2,3+channel*2),16) || 0} onChange={e => { const values=[0,1,2].map(i=>parseInt(line.color.slice(1+i*2,3+i*2),16)||0); values[channel]=Math.max(0,Math.min(255,Number(e.target.value)||0)); updateLine(line.id,{color:'#'+values.map(v=>v.toString(16).padStart(2,'0')).join('')}) }}/></label>)}</div>
              <label className="field-label">{t('pantone')}</label>
              <input className="property-input" placeholder={t('pantonePlaceholder')} value={pantoneCode} onChange={e => setPantoneCode(e.target.value)}/>
              <p className="drawer-help">{t('pantoneHelp')}</p>
            </div>}
          </div>}
        </aside>
        <section className="canvas-area">
          <div className="canvas-toolbar" style={{fontFamily}}>
            <div className="breadcrumb"><span>{t('workspace')}</span><span className="crumb-slash">/</span><strong>{project.name}</strong></div>
            <div className="canvas-tools">
              <button className="icon-button small" title={t('undo')} onClick={undoProject} disabled={undoStack.current.length === 0}><Undo2 size={15} /></button><button className="icon-button small" title={t('redo')} onClick={redoProject} disabled={redoStack.current.length === 0}><Redo2 size={15} /></button><span className="top-divider" />
              <button className="icon-button small" onClick={() => setZoom(z => Math.max(.25, z - .1))} title={t('zoomOut')}><ZoomOut size={15} /></button><button className="zoom-value" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button><button className="icon-button small" onClick={() => setZoom(z => Math.min(3, z + .1))} title={t('zoomIn')}><ZoomIn size={15} /></button><button className="icon-button small" onClick={toggleCanvasFullscreen} title={isFullscreen ? 'Exit canvas fullscreen (Esc)' : 'Canvas fullscreen'}>{isFullscreen ? <Minus size={15} /> : <Maximize2 size={15} />}</button>
            </div>
          </div>
          <div ref={viewportRef} className={`canvas-viewport canvas-theme-${canvasTheme} tool-${activeTool}`} style={{fontFamily}} onPointerDown={onCanvasPointerDown} onPointerMove={onPointerMove} onPointerUp={finishPointer} onPointerCancel={finishPointer} onWheel={e => { e.preventDefault(); if (e.ctrlKey || e.metaKey) { setZoom(z => Math.max(.25, Math.min(3, z * (e.deltaY < 0 ? 1.08 : .92)))) } else { setPan(v => ({ x: v.x - e.deltaX, y: v.y - e.deltaY })) } }}>
            <svg ref={svgRef} className="network-svg" width="100%" height="100%">
              <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
                {project.lines.map(l => { const geometries = routeGeometries(l); return l.stations.slice(1).map((toId, index) => {
                  const fromId = l.stations[index]
                  const a = getStation(fromId), b = getStation(toId)
                  if (!a || !b || l.segmentRouteBreaks?.[segmentKey(fromId, toId, index)]) return null
                  const dx = b.x - a.x, dy = b.y - a.y
                  const basePoints = geometries[index] || [a,b]
                  // Coincident segments on different lines are distributed as full-width parallel lanes.
                  // Sort by line order for stable placement and use a canonical direction so reversed routes offset consistently.
                  const parallelLines = project.lines.filter(other => other.id !== l.id && other.stations.some((stationId, i) => i > 0 && ((other.stations[i - 1] === fromId && stationId === toId) || (other.stations[i - 1] === toId && stationId === fromId))))
                  const laneLines = [...parallelLines.map(other => other.id), l.id].sort((x, y) => project.lines.findIndex(item => item.id === x) - project.lines.findIndex(item => item.id === y))
                  const laneIndex = laneLines.indexOf(l.id)
                  const canonicalForward = fromId.localeCompare(toId) <= 0
                  const canonicalDx = canonicalForward ? dx : -dx
                  const canonicalDy = canonicalForward ? dy : -dy
                  const length = Math.hypot(canonicalDx, canonicalDy) || 1
                  const offset = (laneIndex - (laneLines.length - 1) / 2) * (trackWidth + 2)
                  const ox = (-canonicalDy / length) * offset
                  const oy = (canonicalDx / length) * offset
                  const path = roundedPolylinePath(basePoints.map(point => ({ x: point.x + ox, y: point.y + oy })), project.cornerRadius ?? 24)
                  const key = segmentKey(fromId, toId, index)
                  const infra = l.segmentInfrastructure?.[key] || l.segmentInfrastructure?.[segmentKey(fromId, toId)] || l.infrastructure || 'underground'
                  const inService = l.segmentInService?.[key] !== false
                  const isMultiSelected = multiSegments.some(item => item.lineId === l.id && item.index === index)
                  return <g key={l.id + key} className={isMultiSelected ? 'line-object multi-selected' : 'line-object'}>
                    <path d={path} fill="none" stroke="transparent" strokeWidth={Math.max(22,trackWidth*3)} strokeLinejoin="round" onClick={e => { e.stopPropagation(); if (addStationMode && activeTool === 'select') { const click = worldPoint(e.clientX, e.clientY); let nearest: { point: Point; distance: number } = { point: { x: a.x, y: a.y }, distance: Infinity }; for (let p = 1; p < basePoints.length; p++) { const start = basePoints[p-1], end = basePoints[p], dx = end.x-start.x, dy = end.y-start.y, length2 = dx*dx+dy*dy, ratio = length2 ? Math.max(0,Math.min(1,((click.x-start.x)*dx+(click.y-start.y)*dy)/length2)) : 0, candidate = {x:start.x+ratio*dx,y:start.y+ratio*dy}, distance = Math.hypot(click.x-candidate.x,click.y-candidate.y); if (distance < nearest.distance) nearest = {point:candidate,distance} } insertStationOnSegment(l.id,fromId,toId,index,snapPoint(nearest.point)); return } setMultiStations([]); setMultiSegments([]); setSelectedSegment({ lineId: l.id, from: fromId, to: toId, index }); setSelectedStation(null); setSelectedLine(null); setInspectorTab('properties') }} />
                    {isMultiSelected && <path d={path} fill="none" stroke="#d8f36a" strokeWidth={trackWidth+5} strokeLinecap="round" strokeLinejoin="round" opacity=".48" pointerEvents="none" />}
                    {visibleLayers.infrastructure && infra === 'ground' && <path d={path} fill="none" stroke="#68717b" strokeWidth={laneLines.length === 1 ? trackWidth+6 : trackWidth+2} strokeLinecap="round" strokeLinejoin="round" opacity=".72" pointerEvents="none" />}
                    {visibleLayers.infrastructure && infra === 'elevated' && <path d={path} fill="none" stroke="#f1f3f5" strokeWidth={laneLines.length === 1 ? trackWidth+6 : trackWidth+2} strokeLinecap="round" strokeLinejoin="round" opacity=".95" pointerEvents="none" />}
                    {visibleLayers.tracks && <path d={path} fill="none" stroke={l.color} strokeWidth={trackWidth} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={inService ? undefined : '12 8'} pointerEvents="none" />}
                  </g>
                })})}
                {visibleLayers.stations && project.stations.map(s => {
                  const isInterchange = project.lines.filter(route => route.stations.includes(s.id)).length > 1
                  const isEmphasized = selectedStation === s.id || lineStart === s.id || multiStations.includes(s.id)
                  const inService = s.inService !== false
                  return <g key={s.id} className={`station-object ${isInterchange ? 'interchange-station' : ''} ${multiStations.includes(s.id) ? 'multi-selected-station' : ''}`} onPointerDown={e => { if (activeTool === 'select') { e.stopPropagation(); if (movingStationId === s.id && e.button === 0) { draggedStation.current = false; setDragging({ id: s.id, pointer: worldPoint(e.clientX, e.clientY) }); e.currentTarget.setPointerCapture(e.pointerId) } } }} onClick={e => { e.stopPropagation(); if (draggedStation.current) { draggedStation.current = false; return } if (addStationMode) { if (continuousDrawing) handleStationClick(s.id); else { setSelectedStation(s.id); setSelectedSegment(null); setSelectedLine(null) } } else queueStationClick(s.id) }} onDoubleClick={e => { e.stopPropagation(); handleStationDoubleClick(s.id) }}>
                    {isInterchange ? <>
                      <circle cx={s.x} cy={s.y} r={isEmphasized ? 9.25 : 8.25} fill="none" stroke="#0b0e11" strokeWidth="2.5" strokeDasharray={inService ? undefined : '7 5'} />
                      <circle cx={s.x} cy={s.y} r={isEmphasized ? 8 : 7} fill="#f4f5f0" stroke="none" />
                    </> : <>
                      <circle cx={s.x} cy={s.y} r={isEmphasized ? 7.75 : 6.75} fill="none" stroke={lineStart === s.id ? '#d8f36a' : '#0b0e11'} strokeWidth="2.5" strokeDasharray={inService ? undefined : '7 5'} />
                      <circle cx={s.x} cy={s.y} r={isEmphasized ? 6.5 : 5.5} fill="#f4f5f0" stroke="none" />
                    </>}
                    {visibleLayers.labels && <text x={s.x} y={s.y - (isInterchange ? 19 : 16)} textAnchor="middle" fill="#dfe4e7" fontSize={stationFontSize} fontFamily={fontFamily} pointerEvents="none">{s.name}</text>}
                  </g>
                })}
              </g>
            </svg>
            {marquee && <div className="selection-marquee" style={{ left: Math.min(marquee.start.x, marquee.current.x) * zoom + pan.x, top: Math.min(marquee.start.y, marquee.current.y) * zoom + pan.y, width: Math.abs(marquee.current.x - marquee.start.x) * zoom, height: Math.abs(marquee.current.y - marquee.start.y) * zoom }} />}
            {project.stations.length === 0 && <div className="empty-state"><p><span className="empty-hint-accent">{t('clickCanvas')}</span>{t('emptyHintRest')}</p></div>}
            {isFullscreen && <>
              <div className="fullscreen-left-panel" onPointerDown={e => e.stopPropagation()}>
                <button className="fullscreen-panel-toggle" title={t('toggleLines')} onClick={() => setFullscreenLinesOpen(v => !v)}><PanelLeft size={17}/></button>
                {fullscreenLinesOpen && <div className="fullscreen-panel-content">
                  <div className="fullscreen-panel-title">{t('railwayLines')}</div>
                  <button className="drawer-create" onClick={() => { const item: RailwayLine = { id: crypto.randomUUID(), name: numberedName('linePrefix', project.lines.length + 1), color: palette[project.lines.length % palette.length], stations: [] }; setProject(v => ({...v, lines:[...v.lines,item]})); activateFreshLine(item.id) }}><Plus size={14}/>{t('newLine')}</button>
                  {project.lines.map(item => <button key={item.id} className={`fullscreen-line-item ${activeLineId === item.id ? 'chosen' : ''}`} onClick={() => { setActiveLineId(item.id); setSelectedLine(item.id); setSelectedStation(null); setSelectedSegment(null) }}><span className="drawer-swatch" style={{background:item.color}}/><span>{item.name}</span></button>)}
                </div>}
              </div>
              <div className="fullscreen-right-panel" onPointerDown={e => e.stopPropagation()}>
                <button className="fullscreen-panel-toggle" title={t('inspector')} onClick={() => setFullscreenInspectorOpen(v => !v)}><SlidersHorizontal size={17}/></button>
                {fullscreenInspectorOpen && <div className="fullscreen-panel-content fullscreen-inspector-content">
                  <div className="fullscreen-panel-title">{t('inspector')}</div>
                  <div className="inspector-tabs"><button className={inspectorTab === 'properties' ? 'selected' : ''} onClick={() => setInspectorTab('properties')}>{t('properties')}</button><button className={inspectorTab === 'layers' ? 'selected' : ''} onClick={() => setInspectorTab('layers')}>{t('layers')}</button></div>
                  {inspectorTab === 'layers' ? ([['tracks',t('layerTracks')],['infrastructure',t('layerInfrastructure')],['stations',t('layerStations')],['labels',t('layerLabels')]] as const).map(([key,label]) => <label className="property-row" key={key}><span>{label}</span><input type="checkbox" checked={visibleLayers[key]} onChange={e => setVisibleLayers(v => ({...v,[key]:e.target.checked}))}/></label>) : station ? <><div className="field-label">{t('stationName')}</div><input className="property-input" value={station.name} onChange={e => updateStation(station.id,{name:e.target.value})}/><div className="property-row"><span>{t('positionX')}</span><strong>{Math.round(station.x)}</strong></div><div className="property-row"><span>{t('positionY')}</span><strong>{Math.round(station.y)}</strong></div><button className="delete-property" onClick={deleteSelection}><Trash2 size={13}/>{t('deleteStation')}</button></> : selectedSegment && segmentLine ? <><div className="property-row"><span>{t('railwayLine')}</span><strong>{segmentLine.name}</strong></div><div className="property-row"><span>{t('station')}</span><strong>{getStation(selectedSegment.from)?.name} → {getStation(selectedSegment.to)?.name}</strong></div><div className="infrastructure-options">{(['underground','ground','elevated'] as const).map(kind => <button key={kind} className={segmentInfrastructure === kind ? 'chosen' : ''} onClick={() => updateSegmentInfrastructure(segmentLine.id,selectedSegment.from,selectedSegment.to,kind,selectedSegment.index)}>{t(kind)}</button>)}</div><div className="segment-edit-controls"><button className="segment-reverse-button" onClick={() => toggleSegmentReverse(segmentLine.id,selectedSegment.from,selectedSegment.to,selectedSegment.index ?? 0)}>{t('reverseSegment')}</button><button className="segment-style-button" onClick={() => updateSegmentStyle(segmentLine.id,selectedSegment.from,selectedSegment.to,selectedSegment.index ?? 0,selectedSegmentStyle === 'diagonal' ? 'orthogonal' : 'diagonal')}>{t(selectedSegmentStyle === 'diagonal' ? 'diagonalSegment' : 'orthogonalSegment')}</button></div></> : line ? <><div className="field-label">{t('lineName')}</div><input className="property-input" value={line.name} onChange={e => updateLine(line.id,{name:e.target.value})}/><div className="property-row"><span>{t('connectedStations')}</span><strong>{line.stations.length}</strong></div><button className="delete-property" onClick={deleteSelection}><Trash2 size={13}/>{t('deleteLine')}</button></> : <p className="drawer-help">{t('selectToInspect')}</p>}
                </div>}
              </div>
              <div className="fullscreen-tool-stack" onPointerDown={e => e.stopPropagation()}>
                <button className={`fullscreen-tool-button ${activeTool === 'select' ? 'active' : ''}`} title={t('selectCreate')} onClick={() => {setActiveTool('select');setLineStart(null)}}><MousePointer2 size={18}/></button>
                <button className={`fullscreen-tool-button ${activeTool === 'pan' ? 'active' : ''}`} title={t('panCanvas')} onClick={() => {setActiveTool('pan');setLineStart(null)}}><Hand size={18}/></button>
                <button className="fullscreen-tool-button fullscreen-exit" title="Exit fullscreen (Esc)" onClick={toggleCanvasFullscreen}><Minimize2 size={18}/></button>
              </div>
            </>}
            <div className="canvas-coordinates">X: {Math.round(cursor.x)} &nbsp; Y: {Math.round(cursor.y)}</div>
          </div>
          <footer className="statusbar"><div><span className="status-indicator" /> {t('ready')} <span className="status-divider">·</span> {t('autosaved')}</div><div className="status-right"><span>{t('octilinear')}</span><span className="status-divider">·</span><span>{t('snap')} {snap ? t('on') : t('off')}</span><span className="status-divider">·</span><span>{Math.round(zoom * 100)}% {t('vector')}</span></div></footer>
        </section>
        <aside className="inspector">
          <div className="inspector-heading"><div><SlidersHorizontal size={16} /><span>{t('inspector')}</span></div><button className="icon-button small"><Minus size={15} /></button></div>
          <div className="inspector-tabs"><button className={inspectorTab === 'properties' ? 'selected' : ''} onClick={() => setInspectorTab('properties')}>{t('properties')}</button><button className={inspectorTab === 'layers' ? 'selected' : ''} onClick={() => setInspectorTab('layers')}>{t('layers')}</button></div>
          <div className="inspector-content">
            {inspectorTab === 'layers' ? <>

              <div className="section-heading"><span>{t('layers')}</span></div>
              {([['tracks', t('layerTracks')], ['infrastructure', t('layerInfrastructure')], ['stations', t('layerStations')], ['labels', t('layerLabels')]] as const).map(([key, label]) => <label className="property-row" key={key}><span>{label}</span><input type="checkbox" checked={visibleLayers[key]} onChange={e => setVisibleLayers(v => ({ ...v, [key]: e.target.checked }))} /></label>)}
              <p className="drawer-help">{t('layerHelp')}</p>
            </> : multiSegments.length > 0 ? <>
              <div className="section-heading"><span>Selected segments</span><span className="muted-tag">{multiSegments.length} selected</span></div>
              <label className="field-label field-gap">Set infrastructure for selected segments</label><div className="infrastructure-options">
                <button onClick={() => applyInfrastructureToSelection('underground')}>{t('underground')}</button>
                <button onClick={() => applyInfrastructureToSelection('ground')}>{t('ground')}</button>
                <button onClick={() => applyInfrastructureToSelection('elevated')}>{t('elevated')}</button>
              </div>
              <div className="segment-edit-controls">
                <button className="segment-reverse-button" onClick={toggleReverseForSelection}>{t('reverseSegment')}</button>
                <button className="segment-style-button" disabled={new Set(multiSegments.map(getEffectiveSegmentStyle)).size !== 1} onClick={() => applyStyleToSelection(getEffectiveSegmentStyle(multiSegments[0]) === 'diagonal' ? 'orthogonal' : 'diagonal')}>{new Set(multiSegments.map(getEffectiveSegmentStyle)).size !== 1 ? '形状不一致' : t(getEffectiveSegmentStyle(multiSegments[0]) === 'diagonal' ? 'diagonalSegment' : 'orthogonalSegment')}</button>
              </div>
              <button className="delete-property" onClick={() => { setMultiSegments([]); setMultiStations([]) }}>Clear selection</button>
            </> : station ? <>
              <div className="section-heading"><span>{t('station')}</span><span className="muted-tag">{t('selected')}</span></div>
              <label className="field-label">{t('stationName')}</label><input className="property-input" value={station.name} onChange={e => updateStation(station.id, { name: e.target.value })} />
              <div className="property-row"><span>{t('positionX')}</span><strong>{Math.round(station.x)}</strong></div><div className="property-row"><span>{t('positionY')}</span><strong>{Math.round(station.y)}</strong></div>
              <label className="property-row"><span>{t('inService')}</span><input type="checkbox" checked={station.inService !== false} onChange={() => toggleStationService(station.id)} /></label>
              <button className="delete-property" onClick={deleteSelection}><Trash2 size={13} /> {t('deleteStation')}</button>
            </> : selectedSegment && segmentLine ? <>
              <div className="section-heading"><span>{t('infrastructure')}</span><span className="muted-tag">{t('selected')}</span></div>
              <div className="property-row"><span>{t('railwayLine')}</span><strong>{segmentLine.name}</strong></div>
              <div className="property-row"><span>{t('station')}</span><strong>{getStation(selectedSegment.from)?.name} → {getStation(selectedSegment.to)?.name}</strong></div>
              <label className="property-row"><span>{t('inService')}</span><input type="checkbox" checked={segmentLine.segmentInService?.[selectedSegmentKey] !== false} onChange={() => toggleSegmentService(segmentLine.id, selectedSegment.from, selectedSegment.to, selectedSegment.index ?? 0)} /></label>
              <label className="field-label field-gap">{t('infrastructure')}</label><div className="infrastructure-options">
                <button className={segmentInfrastructure === 'underground' ? 'chosen' : ''} onClick={() => updateSegmentInfrastructure(segmentLine.id, selectedSegment.from, selectedSegment.to, 'underground', selectedSegment.index)}>{t('underground')}</button>
                <button className={segmentInfrastructure === 'ground' ? 'chosen' : ''} onClick={() => updateSegmentInfrastructure(segmentLine.id, selectedSegment.from, selectedSegment.to, 'ground', selectedSegment.index)}>{t('ground')}</button>
                <button className={segmentInfrastructure === 'elevated' ? 'chosen' : ''} onClick={() => updateSegmentInfrastructure(segmentLine.id, selectedSegment.from, selectedSegment.to, 'elevated', selectedSegment.index)}>{t('elevated')}</button>
              </div>
              <div className="segment-edit-controls">
                <button className="segment-reverse-button" onClick={() => toggleSegmentReverse(segmentLine.id, selectedSegment.from, selectedSegment.to, selectedSegment.index ?? 0)}>{t('reverseSegment')}</button>
                <button className="segment-style-button" onClick={() => updateSegmentStyle(segmentLine.id, selectedSegment.from, selectedSegment.to, selectedSegment.index ?? 0, selectedSegmentStyle === 'diagonal' ? 'orthogonal' : 'diagonal')}>{t(selectedSegmentStyle === 'diagonal' ? 'diagonalSegment' : 'orthogonalSegment')}</button>
              </div>
            </> : line ? <>
              <div className="section-heading"><span>{t('railwayLine')}</span><span className="muted-tag">{t('selected')}</span></div>
              <label className="field-label">{t('lineName')}</label><input className="property-input" value={line.name} onChange={e => updateLine(line.id, { name: e.target.value })} />
              <div className="property-row"><span>{t('connectedStations')}</span><strong>{line.stations.length}</strong></div><button className="delete-property" onClick={deleteSelection}><Trash2 size={13} /> {t('deleteLine')}</button>
            </> : <>
              <div className="section-heading"><span>{t('selection')}</span><span className="muted-tag">{t("zeroItems")}</span></div>
              <div className="selection-card"><div className="selection-symbol"><MousePointer2 size={17} /></div><div><strong>{t('nothingSelected')}</strong><p>{t('selectToInspect')}</p></div></div>
            </>}
            <div className="inspector-rule" /><div className="section-heading"><span>{t('document')}</span><Activity size={14} className="muted-icon" /></div>
            <div className="property-row"><span>{t('name')}</span><strong>{project.name}</strong></div><div className="property-row"><span>{t('geometry')}</span><strong>{t('octilinearReady')}</strong></div><div className="property-row"><span>{t('canvas')}</span><strong>{t('infinite')}</strong></div>
            <div className="inspector-rule" /><div className="section-heading"><span>{t('network')}</span><span className="muted-tag">{project.stations.length ? t('active') : t('empty')}</span></div>
            <div className="network-stats"><div><strong>{project.stations.length}</strong><span>{t('stations')}</span></div><div><strong>{project.lines.length}</strong><span>{t('lines')}</span></div><div><strong>{project.lines.reduce((n, l) => n + Math.max(0, l.stations.length - 1), 0)}</strong><span>{t('segments')}</span></div></div>
            <button className="add-line-button" onClick={() => { const item: RailwayLine = {id:crypto.randomUUID(),name:numberedName("linePrefix", project.lines.length+1),color:palette[project.lines.length%palette.length],stations:[]}; setProject(v=>({...v,lines:[...v.lines,item]})); activateFreshLine(item.id); setDrawerOpen(true) }}><Plus size={14} /> {t('createLine')}</button>
          </div>
          <div className="inspector-footer"><Layers3 size={14} /><span>{t('documentStructure')}</span><ChevronDown size={14} /></div>
        </aside>
      </section>
    </main>
  )
}
