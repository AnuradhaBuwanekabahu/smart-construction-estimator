import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { 
  Square, 
  Minus, 
  DoorOpen, 
  Layout, 
  MousePointer2, 
  Trash2, 
  Copy, 
  RotateCw, 
  Ruler, 
  Plus, 
  Layers,
  ChevronRight,
  Maximize2,
  Undo2,
  Redo2
} from 'lucide-react';

// ─── Constants & Types ────────────────────────────────────────────────────────
const GRID = 20;
const ROOM_COLORS = [
  'rgba(59, 130, 246, 0.25)', // Blue
  'rgba(16, 185, 129, 0.25)', // Green
  'rgba(245, 158, 11, 0.25)', // Amber
  'rgba(239, 68, 68, 0.25)',  // Red
  'rgba(168, 85, 247, 0.25)', // Purple
  'rgba(20, 184, 166, 0.25)', // Teal
];

const LIBRARY_ITEMS = [
  { category: 'Living & Bedroom', items: [
    { type: 'sofa',  label: 'Sofa',  icon: '🛋️', w: 100, h: 50 },
    { type: 'bed',   label: 'Bed',   icon: '🛏️', w: 100, h: 120 },
    { type: 'tv',    label: 'TV Unit', icon: '📺', w: 80, h: 20 },
    { type: 'wardrobe', label: 'Wardrobe', icon: '🚪', w: 80, h: 40 },
    { type: 'rug',   label: 'Rug',   icon: '⬛', w: 160, h: 100, color: 'rgba(255,255,255,0.05)' },
  ]},
  { category: 'Kitchen & Dining', items: [
    { type: 'table', label: 'Dining Table', icon: '🍽️', w: 80,  h: 80 },
    { type: 'chair', label: 'Chair', icon: '🪑', w: 40,  h: 40 },
    { type: 'sink',  label: 'Sink',  icon: '🚰', w: 60,  h: 40 },
  ]},
  { category: 'Bathroom', items: [
    { type: 'toilet',  label: 'Toilet',  icon: '🚽', w: 40, h: 60 },
    { type: 'bathtub', label: 'Bathtub', icon: '🛁', w: 140, h: 70 },
  ]},
  { category: 'Construction', items: [
    { type: 'stairs', label: 'Stairs', icon: '🪜', w: 80, h: 160 },
  ]}
];

// ─── Component ────────────────────────────────────────────────────────────────
const PlanCanvas = ({ onSave, backgroundImage, initialObjects }) => {
  const { t } = useLanguage();
  const canvasRef = useRef(null);
  
  // -- State --
  const [activeFloorIdx, setActiveFloorIdx] = useState(0);
  const [floors, setFloors] = useState([
    { id: 1, name: 'Floor 1', objects: initialObjects || [] }
  ]);
  
  // -- History --
  const [history, setHistory] = useState([[{ id: 1, name: 'Floor 1', objects: initialObjects || [] }]]);
  const [historyStep, setHistoryStep] = useState(0);

  const pushHistory = useCallback((newFloors) => {
    const nextHistory = history.slice(0, historyStep + 1);
    nextHistory.push(JSON.parse(JSON.stringify(newFloors)));
    if (nextHistory.length > 50) nextHistory.shift();
    setHistory(nextHistory);
    setHistoryStep(nextHistory.length - 1);
    setFloors(newFloors);
  }, [history, historyStep]);

  const undo = useCallback(() => {
    if (historyStep > 0) {
      const prev = history[historyStep - 1];
      setHistoryStep(historyStep - 1);
      setFloors(JSON.parse(JSON.stringify(prev)));
      setSelectedId(null);
    }
  }, [history, historyStep]);

  const redo = useCallback(() => {
    if (historyStep < history.length - 1) {
      const next = history[historyStep + 1];
      setHistoryStep(historyStep + 1);
      setFloors(JSON.parse(JSON.stringify(next)));
      setSelectedId(null);
    }
  }, [history, historyStep]);
  
  const [tool, setTool] = useState('room'); // 'select', 'room', 'wall', 'door', 'window', 'measure'
  const [selectedId, setSelectedId] = useState(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPt, setStartPt] = useState(null);
  const [currentPt, setCurrentPt] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState(null); // 'move', 'resize', 'rotate'
  const [resizeHandle, setResizeHandle] = useState(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [bgImg, setBgImg] = useState(null);
  const [wallThickness] = useState(8);

  // -- Derived --
  const objects = useMemo(() => floors[activeFloorIdx].objects, [floors, activeFloorIdx]);
  const selectedObj = useMemo(() => objects.find(o => o.id === selectedId), [objects, selectedId]);

  // -- Initialization --
  useEffect(() => {
    if (backgroundImage) {
      const img = new Image();
      img.onload = () => setBgImg(img);
      img.src = backgroundImage;
    }
  }, [backgroundImage]);

  const snap = (v) => Math.round(v / GRID) * GRID;

  const getPos = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / zoom - pan.x;
    const y = (e.clientY - rect.top) / zoom - pan.y;
    return { x: snap(x), y: snap(y), rawX: x, rawY: y };
  }, [zoom, pan]);

  // -- Object Operations --
  const updateObjects = useCallback((newObjs, push = false) => {
    const nextFloors = floors.map((f, i) => i === activeFloorIdx ? { ...f, objects: newObjs } : f);
    if (push) pushHistory(nextFloors);
    else setFloors(nextFloors);
  }, [floors, activeFloorIdx, pushHistory]);

  const addObject = (obj) => {
    const newObjs = [...objects, { ...obj, id: Date.now() }];
    updateObjects(newObjs, true);
    return newObjs;
  };

  const deleteSelected = () => {
    if (selectedId) {
      updateObjects(objects.filter(o => o.id !== selectedId), true);
      setSelectedId(null);
    }
  };

  const cloneSelected = () => {
    if (selectedObj) {
      const copy = { ...selectedObj, id: Date.now(), x: (selectedObj.x || selectedObj.x1) + 20, y: (selectedObj.y || selectedObj.y1) + 20 };
      if (copy.x2) { copy.x2 += 20; copy.y2 += 20; }
      updateObjects([...objects, copy], true);
      setSelectedId(copy.id);
    }
  };

  // -- Hit Testing --
  const getHitHandle = (obj, pos) => {
    const handles = getResizeHandles(obj);
    for (const [key, h] of Object.entries(handles)) {
      if (Math.hypot(pos.rawX - h.x, pos.rawY - h.y) < 10 / zoom) return key;
    }
    return null;
  };

  const isRotationHit = (obj, pos) => {
    if (!['furniture', 'door', 'window', 'room'].includes(obj.type)) return false;
    const rotPos = getRotationHandlePos(obj);
    if (!rotPos) return false;
    return Math.hypot(pos.rawX - rotPos.x, pos.rawY - rotPos.y) < 12 / zoom;
  };

  const findHitObject = (pos) => {
    // Reverse search to find top-most
    for (let i = objects.length - 1; i >= 0; i--) {
      const o = objects[i];
      if (o.type === 'room' || o.type === 'furniture') {
        if (pos.rawX >= o.x && pos.rawX <= o.x + o.w && pos.rawY >= o.y && pos.rawY <= o.y + o.h) return o;
      } else if (o.type === 'wall') {
        const d = distToSegment(pos.rawX, pos.rawY, o.x1, o.y1, o.x2, o.y2);
        if (d < 10) return o;
      } else if (o.type === 'door' || o.type === 'window') {
        if (Math.hypot(pos.rawX - o.x, pos.rawY - o.y) < 30) return o;
      }
    }
    return null;
  };

  const distToSegment = (px, py, x1, y1, x2, y2) => {
    const l2 = (x1 - x2) ** 2 + (y1 - y2) ** 2;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  };

  const getResizeHandles = (o) => {
    if (o.type === 'room' || o.type === 'furniture') {
      return {
        nw: { x: o.x, y: o.y },
        ne: { x: o.x + o.w, y: o.y },
        sw: { x: o.x, y: o.y + o.h },
        se: { x: o.x + o.w, y: o.y + o.h },
        n:  { x: o.x + o.w/2, y: o.y },
        s:  { x: o.x + o.w/2, y: o.y + o.h },
        w:  { x: o.x, y: o.y + o.h/2 },
        e:  { x: o.x + o.w, y: o.y + o.h/2 },
      };
    }
    if (o.type === 'wall') {
      return {
        p1: { x: o.x1, y: o.y1 },
        p2: { x: o.x2, y: o.y2 },
      };
    }
    if (o.type === 'door' || o.type === 'window') {
      const angle = (o.rotation || 0) * Math.PI / 180;
      const hw = (o.size || 40) / 2;
      return {
        left:  { x: o.x - Math.cos(angle) * hw, y: o.y - Math.sin(angle) * hw },
        right: { x: o.x + Math.cos(angle) * hw, y: o.y + Math.sin(angle) * hw },
      };
    }
    return {};
  };

  const getRotationHandlePos = (o) => {
    if (o.type === 'room' || o.type === 'furniture') {
      return { x: o.x + o.w/2, y: o.y - 30 };
    }
    if (o.type === 'door' || o.type === 'window') {
      return { x: o.x, y: o.y - 40 };
    }
    return null;
  };

  // -- Drawing Logic --
  const drawLine = (ctx, x1, y1, x2, y2, color, width, dashed = false) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dashed) ctx.setLineDash([5, 5]);
    else ctx.setLineDash([]);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    // Clear & Transform
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.setTransform(zoom, 0, 0, zoom, pan.x * zoom, pan.y * zoom);

    // Grid
    const W = canvas.width / zoom;
    const H = canvas.height / zoom;
    const startX = -pan.x - ((-pan.x) % GRID);
    const startY = -pan.y - ((-pan.y) % GRID);
    
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1/zoom;
    for (let x = startX - GRID; x < startX + W + GRID; x += GRID) {
      ctx.moveTo(x, -pan.y);
      ctx.lineTo(x, -pan.y + H);
    }
    for (let y = startY - GRID; y < startY + H + GRID; y += GRID) {
      ctx.moveTo(-pan.x, y);
      ctx.lineTo(-pan.x + W, y);
    }
    ctx.stroke();

    // Background Image
    if (bgImg) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.drawImage(bgImg, 0, 0);
      ctx.restore();
    }

    // Objects
    objects.forEach(o => {
      const isSel = o.id === selectedId;
      ctx.save();
      
      if (o.type === 'room') {
        ctx.fillStyle = o.color || 'rgba(59, 130, 246, 0.2)';
        ctx.strokeStyle = isSel ? '#fbbf24' : '#60a5fa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.rect(o.x, o.y, o.w, o.h);
        ctx.fill();
        ctx.stroke();
        
        // Dimensions
        ctx.fillStyle = '#94a3b8';
        ctx.font = `${12/zoom}px Inter`;
        ctx.textAlign = 'center';
        const wFt = (Math.abs(o.w) / 20 * 1.5).toFixed(1);
        const hFt = (Math.abs(o.h) / 20 * 1.5).toFixed(1);
        ctx.fillText(`${wFt}'`, o.x + o.w / 2, o.y - 5);
        ctx.save();
        ctx.translate(o.x - 5, o.y + o.h/2);
        ctx.rotate(-Math.PI/2);
        ctx.fillText(`${hFt}'`, 0, 0);
        ctx.restore();
      }

      if (o.type === 'furniture') {
        ctx.translate(o.x + o.w/2, o.y + o.h/2);
        ctx.rotate((o.rotation || 0) * Math.PI / 180);
        ctx.translate(-(o.x + o.w/2), -(o.y + o.h/2));
        
        ctx.fillStyle = o.color || 'rgba(255, 255, 255, 0.1)';
        ctx.strokeStyle = isSel ? '#fbbf24' : '#475569';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(o.x, o.y, o.w, o.h, 6);
        ctx.fill();
        ctx.stroke();
        
        ctx.fillStyle = '#fff';
        ctx.font = `${14/zoom}px Inter`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        let icon = '?';
        LIBRARY_ITEMS.forEach(cat => {
          const item = cat.items.find(i => i.type === o.itemType);
          if (item) icon = item.icon;
        });
        
        if (o.itemType === 'stairs') {
          // Custom Stairs drawing (Relative to object center)
          ctx.strokeStyle = isSel ? '#fbbf24' : '#94a3b8';
          ctx.lineWidth = 1.5;
          const stepSize = 15;
          const hw = o.w / 2;
          const hh = o.h / 2;
          const isVert = o.h > o.w;
          
          if (isVert) {
            for (let sy = -hh + stepSize; sy < hh; sy += stepSize) {
              ctx.beginPath(); ctx.moveTo(-hw, sy); ctx.lineTo(hw, sy); ctx.stroke();
            }
          } else {
            for (let sx = -hw + stepSize; sx < hw; sx += stepSize) {
              ctx.beginPath(); ctx.moveTo(sx, -hh); ctx.lineTo(sx, hh); ctx.stroke();
            }
          }
          // Border
          ctx.strokeRect(-hw, -hh, o.w, o.h);
        } else {
          ctx.fillText(icon, 0, 0);
        }
      }

      if (o.type === 'wall') {
        ctx.strokeStyle = isSel ? '#fbbf24' : '#e2e8f0';
        ctx.lineWidth = o.thickness || 8;
        ctx.lineCap = 'square';
        ctx.beginPath();
        ctx.moveTo(o.x1, o.y1);
        ctx.lineTo(o.x2, o.y2);
        ctx.stroke();
        
        const len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
        const ft = (len / 20 * 1.5).toFixed(1);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px Inter';
        ctx.fillText(`${ft}'`, (o.x1 + o.x2)/2, (o.y1 + o.y2)/2 - 10);
      }

      if (o.type === 'door' || o.type === 'window') {
        ctx.translate(o.x, o.y);
        ctx.rotate((o.rotation || 0) * Math.PI / 180);
        
        if (o.type === 'door') {
          const sz = o.size || 40;
          ctx.strokeStyle = isSel ? '#fbbf24' : '#f59e0b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(-sz/2, 0, sz, 0, -Math.PI/2, true);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-sz/2, 0);
          ctx.lineTo(-sz/2, -sz);
          ctx.stroke();
          ctx.strokeRect(-sz/2, -2, sz, 4);
        } else {
          const sz = o.size || 60;
          ctx.strokeStyle = isSel ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.strokeRect(-sz/2, -5, sz, 10);
          ctx.beginPath();
          ctx.moveTo(-sz/2, 0); ctx.lineTo(sz/2, 0); ctx.stroke();
        }
      }
      
      ctx.restore();
    });

    // Selection UI
    if (selectedObj) {
      ctx.save();
      const handles = getResizeHandles(selectedObj);
      const rotPos = getRotationHandlePos(selectedObj);

      // Selection overlay/bounding box
      if (selectedObj.type === 'room' || selectedObj.type === 'furniture') {
        ctx.strokeStyle = '#10b981';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.strokeRect(selectedObj.x - 2, selectedObj.y - 2, (selectedObj.w || 0) + 4, (selectedObj.h || 0) + 4);
        ctx.setLineDash([]);
      }

      // Draw all handles
      ctx.fillStyle = '#10b981';
      Object.values(handles).forEach(h => {
        ctx.beginPath();
        ctx.arc(h.x, h.y, 4/zoom, 0, Math.PI*2);
        ctx.fill();
      });

      // Rotation Handle
      if (rotPos) {
        ctx.beginPath();
        const cx = selectedObj.x + (selectedObj.w || 0) / 2 || selectedObj.x;
        const cy = selectedObj.y + (selectedObj.h || 0) / 2 || selectedObj.y;
        ctx.moveTo(cx, cy); // Line from center to handle
        ctx.lineTo(rotPos.x, rotPos.y);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(rotPos.x, rotPos.y, 6/zoom, 0, Math.PI*2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `${8/zoom}px Inter`;
        ctx.textAlign = 'center';
        ctx.fillText('⟳', rotPos.x, rotPos.y + 3/zoom);
      }
      ctx.restore();
    }

    // Ghost / Current Drawing
    if (isDrawing && startPt && currentPt) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      if (tool === 'room') {
        ctx.fillStyle = ROOM_COLORS[0];
        ctx.strokeStyle = '#fff';
        const w = currentPt.x - startPt.x;
        const h = currentPt.y - startPt.y;
        ctx.fillRect(startPt.x, startPt.y, w, h);
        ctx.strokeRect(startPt.x, startPt.y, w, h);
      } else if (tool === 'wall') {
        drawLine(ctx, startPt.x, startPt.y, currentPt.x, currentPt.y, '#fff', wallThickness);
      } else if (tool === 'measure') {
        drawLine(ctx, startPt.x, startPt.y, currentPt.rawX, currentPt.rawY, '#fbbf24', 2, true);
        const dist = Math.hypot(currentPt.rawX - startPt.x, currentPt.rawY - startPt.y);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '12px Inter';
        ctx.fillText(`${(dist/20*1.5).toFixed(1)}'`, currentPt.rawX + 5, currentPt.rawY + 5);
      }
      ctx.restore();
    }

    // Measure overlays persistence (if we wanted them, but the plan asked for temporary distance)
    // We'll just keep them while drawing for now as per "allow users to measure distances between points"

  }, [objects, selectedId, selectedObj, zoom, pan, isDrawing, startPt, currentPt, tool, wallThickness, bgImg]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;
      render();
    };
    window.addEventListener('resize', resize);
    resize();
    return () => window.removeEventListener('resize', resize);
  }, [render]);

  useEffect(() => { render(); }, [render]);

  // -- Interaction Handlers --
  const onMouseDown = (e) => {
    const pos = getPos(e);
    setStartPt(pos);
    setCurrentPt(pos);

    if (e.button === 1 || tool === 'pan') {
      setDragMode('pan');
      setIsDragging(true);
      setDragOffset({ x: e.clientX, y: e.clientY });
      return;
    }

    if (tool === 'select') {
      if (selectedObj) {
        const handle = getHitHandle(selectedObj, pos);
        if (handle) {
          setDragMode('resize');
          setResizeHandle(handle);
          setIsDragging(true);
          return;
        }
        if (isRotationHit(selectedObj, pos)) {
          setDragMode('rotate');
          setIsDragging(true);
          return;
        }
      }

      const hit = findHitObject(pos);
      if (hit) {
        setSelectedId(hit.id);
        setDragMode('move');
        setIsDragging(true);
        if (hit.x !== undefined) setDragOffset({ x: pos.rawX - hit.x, y: pos.rawY - hit.y });
        else setDragOffset({ x: pos.rawX - hit.x1, y: pos.rawY - hit.y1 });
      } else {
        setSelectedId(null);
      }
    } else {
      setIsDrawing(true);
    }
  };

  const onMouseMove = (e) => {
    const pos = getPos(e);
    setCurrentPt(pos);

    if (isDragging) {
      if (dragMode === 'pan') {
        const dx = (e.clientX - dragOffset.x) / zoom;
        const dy = (e.clientY - dragOffset.y) / zoom;
        setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
        setDragOffset({ x: e.clientX, y: e.clientY });
      } else if (dragMode === 'move' && selectedObj) {
        const newObjs = objects.map(o => {
          if (o.id !== selectedId) return o;
          if (o.x !== undefined) return { ...o, x: snap(pos.rawX - dragOffset.x), y: snap(pos.rawY - dragOffset.y) };
          const dx = snap(pos.rawX - dragOffset.x) - o.x1;
          const dy = snap(pos.rawY - dragOffset.y) - o.y1;
          return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
        });
        updateObjects(newObjs);
      } else if (dragMode === 'resize' && selectedObj) {
        if (selectedObj.type === 'room' || selectedObj.type === 'furniture') {
          let { x, y, w, h } = selectedObj;
          if (resizeHandle.includes('e')) w = snap(pos.rawX - x);
          if (resizeHandle.includes('w')) { const nx = snap(pos.rawX); w += (x - nx); x = nx; }
          if (resizeHandle.includes('s')) h = snap(pos.rawY - y);
          if (resizeHandle.includes('n')) { const ny = snap(pos.rawY); h += (y - ny); y = ny; }
          updateObjects(objects.map(o => o.id === selectedId ? { ...o, x, y, w: Math.abs(w), h: Math.abs(h) } : o));
        } else if (selectedObj.type === 'wall') {
          updateObjects(objects.map(o => o.id === selectedId ? { ...o, [resizeHandle === 'p1' ? 'x1' : 'x2']: pos.x, [resizeHandle === 'p1' ? 'y1' : 'y2']: pos.y } : o));
        } else if (selectedObj.type === 'door' || selectedObj.type === 'window') {
          const dist = Math.hypot(pos.rawX - selectedObj.x, pos.rawY - selectedObj.y);
          updateObjects(objects.map(o => o.id === selectedId ? { ...o, size: snap(dist * 2) } : o));
        }
      } else if (dragMode === 'rotate' && selectedObj) {
        const cx = selectedObj.x + selectedObj.w / 2 || selectedObj.x;
        const cy = selectedObj.y + selectedObj.h / 2 || selectedObj.y;
        const angle = Math.atan2(pos.rawY - cy, pos.rawX - cx) * 180 / Math.PI + 90;
        updateObjects(objects.map(o => o.id === selectedId ? { ...o, rotation: Math.round(angle / 15) * 15 } : o));
      }
    }
  };


  const onWheel = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom(z => Math.max(0.1, Math.min(5, z * factor)));
  };

  const onDragOver = (e) => e.preventDefault();
  const onDrop = (e) => {
    const data = JSON.parse(e.dataTransfer.getData('item'));
    const pos = getPos(e);
    addObject({
      type: 'furniture',
      itemType: data.type,
      x: pos.x - data.w/2,
      y: pos.y - data.h/2,
      w: data.w,
      h: data.h,
      rotation: 0
    });
  };

  // -- Keyboard Shortcuts --
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
      if ((e.ctrlKey || e.metaKey) && e.key === 'd') { e.preventDefault(); cloneSelected(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); redo(); }
      
      if (e.key === 'v') setTool('select');
      if (e.key === 'r') setTool('room');
      if (e.key === 'w') setTool('wall');
      if (e.key === 'd') setTool('door');
      if (e.key === 'i') setTool('window');
      if (e.key === 'm') setTool('measure');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId, selectedObj, objects, deleteSelected, cloneSelected, undo, redo]);

  // -- Interaction --
  const onMouseUp = () => {
    if (isDragging && dragMode !== 'pan') {
       // Drag finished, push final state to history
       pushHistory(floors);
    }
    
    if (isDrawing) {
      if (tool === 'room') {
        const w = Math.abs(currentPt.x - startPt.x);
        const h = Math.abs(currentPt.y - startPt.y);
        if (w > 10 && h > 10) addObject({ type: 'room', x: Math.min(startPt.x, currentPt.x), y: Math.min(startPt.y, currentPt.y), w, h, color: ROOM_COLORS[objects.length % ROOM_COLORS.length] });
      } else if (tool === 'wall') {
        if (Math.hypot(currentPt.x - startPt.x, currentPt.y - startPt.y) > 10) addObject({ type: 'wall', x1: startPt.x, y1: startPt.y, x2: currentPt.x, y2: currentPt.y, thickness: wallThickness });
      } else if (tool === 'door' || tool === 'window') {
        addObject({ type: tool, x: currentPt.x, y: currentPt.y, rotation: 0, size: tool === 'door' ? 40 : 60 });
      }
    }
    setIsDrawing(false);
    setIsDragging(false);
    setDragMode(null);
  };
  
  // -- UI Layout helpers --
  const floorsList = floors.map((f, i) => (
    <button 
      key={f.id} 
      className={`btn-floor ${i === activeFloorIdx ? 'active' : ''}`}
      onClick={() => { setActiveFloorIdx(i); setSelectedId(null); }}
    >
      {f.name}
    </button>
  ));

  return (
    <div className="editor-container">
      {/* Top Toolbar */}
      <div className="toolbar top-toolbar">
        <div className="tool-group">
          <ToolBtn id="select" icon={<MousePointer2 size={18}/>} active={tool === 'select'} set={setTool} tip="Select (V)" />
          <ToolBtn id="room" icon={<Square size={18}/>} active={tool === 'room'} set={setTool} tip="Room (R)" />
          <ToolBtn id="wall" icon={<Minus size={18}/>} active={tool === 'wall'} set={setTool} tip="Wall (W)" />
          <ToolBtn id="door" icon={<DoorOpen size={18}/>} active={tool === 'door'} set={setTool} tip="Door (D)" />
          <ToolBtn id="window" icon={<Layout size={18}/>} active={tool === 'window'} set={setTool} tip="Window (I)" />
          <ToolBtn id="measure" icon={<Ruler size={18}/>} active={tool === 'measure'} set={setTool} tip="Measure (M)" />
        </div>
        
        <div className="divider" />
        
        <div className="tool-group">
          <button className="tool-btn" onClick={undo} disabled={historyStep === 0} title="Undo (Ctrl+Z)"><Undo2 size={18}/></button>
          <button className="tool-btn" onClick={redo} disabled={historyStep === history.length - 1} title="Redo (Ctrl+Y)"><Redo2 size={18}/></button>
        </div>
        
        <div className="divider" />
        
        <div className="tool-group">
          <button className="tool-btn" onClick={() => setZoom(z => Math.min(5, z * 1.2))} title="Zoom In">+</button>
          <span className="zoom-text">{Math.round(zoom * 100)}%</span>
          <button className="tool-btn" onClick={() => setZoom(z => Math.max(0.1, z * 0.8))} title="Zoom Out">-</button>
          <button className="tool-btn" onClick={() => { setZoom(1); setPan({x:0, y:0}); }} title="Reset View"><Maximize2 size={16}/></button>
        </div>
        
        <div style={{ flex: 1 }} />
        
        <button className="btn-save" onClick={() => onSave({ objects })}>
           <ChevronRight size={18} /> {t('use_plan')}
        </button>
      </div>

      <div className="main-area">
        {/* Main Canvas */}
        <canvas 
          ref={canvasRef}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onWheel={onWheel}
          onDragOver={onDragOver}
          onDrop={onDrop}
          className={`canvas ${tool}`}
        />

        {/* Right Library */}
        <div className="library-panel">
          <h4 className="panel-title">Objects</h4>
          <div className="library-scroll">
            {LIBRARY_ITEMS.map(cat => (
              <div key={cat.category} className="library-category">
                <h5 className="category-title">{cat.category}</h5>
                <div className="item-grid">
                  {cat.items.map(item => (
                    <div 
                      key={item.type} 
                      className="library-item"
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('item', JSON.stringify(item))}
                    >
                      <span className="item-icon">{item.icon}</span>
                      <span className="item-label">{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          
          {selectedObj && (
            <div className="properties-panel animate-slide-up">
               <h4 className="panel-title">Properties</h4>
               {selectedObj.type === 'wall' && (
                 <div className="prop-row">
                   <label>Thickness</label>
                   <input type="range" min="4" max="24" step="2" value={selectedObj.thickness || 8} 
                     onChange={(e) => updateObjects(objects.map(o => o.id === selectedId ? {...o, thickness: parseInt(e.target.value)} : o))} />
                 </div>
               )}
               {selectedObj.type === 'furniture' && (
                 <div className="prop-row">
                   <label>Rotation</label>
                   <div style={{ display: 'flex', gap: '4px' }}>
                     <button className="tool-btn" style={{flex: 1}} onClick={() => updateObjects(objects.map(o => o.id === selectedId ? {...o, rotation: (o.rotation || 0) + 90} : o))}>+90°</button>
                     <button className="tool-btn" style={{flex: 1}} onClick={() => updateObjects(objects.map(o => o.id === selectedId ? {...o, rotation: (o.rotation || 0) - 90} : o))}>-90°</button>
                   </div>
                 </div>
               )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Toolbar */}
      <div className="toolbar bottom-toolbar">
         <div className="floors-container">
            <Layers size={18} style={{ color: 'var(--text-muted)', marginRight: 10 }} />
            {floorsList}
            <button className="btn-floor add" onClick={() => setFloors([...floors, { id: Date.now(), name: `Floor ${floors.length + 1}`, objects: [] }])}>
              <Plus size={14} />
            </button>
         </div>
         
         <div className="divider" />
         
         {selectedId && (
           <div className="tool-group animate-slide-up" style={{ display: 'flex', gap: '8px' }}>
             {(selectedObj.type === 'furniture' || selectedObj.type === 'door' || selectedObj.type === 'window') && (
               <button className="action-btn" onClick={() => updateObjects(objects.map(o => o.id === selectedId ? {...o, rotation: (o.rotation || 0) + 90} : o))} title="Rotate 90 deg">
                 <RotateCw size={16}/> Rotate
               </button>
             )}
             <button className="action-btn" onClick={cloneSelected} title="Clone (Ctrl+D)"><Copy size={16}/> Clone</button>
             <button className="action-btn delete" onClick={deleteSelected} title="Delete (Del)"><Trash2 size={16}/> Delete</button>
           </div>
         )}
      </div>

      <style>{`
        .editor-container {
          display: flex;
          flex-direction: column;
          height: 100%;
          background: #0f172a;
          color: #fff;
          font-family: 'Inter', sans-serif;
          overflow: hidden;
        }
        .toolbar {
          display: flex;
          align-items: center;
          padding: 8px 16px;
          background: rgba(30, 41, 59, 0.8);
          backdrop-filter: blur(8px);
          z-index: 10;
        }
        .top-toolbar { border-bottom: 1px solid #1e293b; }
        .bottom-toolbar { border-top: 1px solid #1e293b; height: 52px; }
        
        .tool-group { display: flex; gap: 4px; align-items: center; }
        .divider { width: 1px; height: 24px; background: #334155; margin: 0 12px; }
        
        .tool-btn {
          width: 36px;
          height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
          border: 1px solid transparent;
          background: transparent;
          color: #94a3b8;
          cursor: pointer;
          transition: all 0.2s;
        }
        .tool-btn:hover { background: rgba(255,255,255,0.05); color: #fff; }
        .tool-btn.active { background: var(--primary, #fbbf24); color: #000; border-color: transparent; }
        
        .zoom-text { font-size: 11px; color: #94a3b8; min-width: 40px; text-align: center; }
        
        .main-area { flex: 1; display: flex; position: relative; overflow: hidden; }
        .canvas { flex: 1; outline: none; cursor: crosshair; }
        .canvas.select { cursor: default; }
        
        .library-panel {
          width: 210px;
          background: rgba(30, 41, 59, 0.5);
          border-left: 1px solid #1e293b;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .library-scroll { flex: 1; overflow-y: auto; padding-right: 4px; }
        .library-scroll::-webkit-scrollbar { width: 4px; }
        .library-scroll::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
        
        .library-category { margin-bottom: 24px; }
        .category-title { 
          font-size: 11px; 
          color: #94a3b8; 
          text-transform: uppercase; 
          margin-bottom: 12px; 
          border-bottom: 1px solid #334155; 
          padding-bottom: 6px; 
          font-weight: 600;
          letter-spacing: 0.05em;
        }
        .panel-title { font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #fbbf24; margin-bottom: 12px; font-weight: 700; }
        
        .item-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .library-item {
          background: rgba(255,255,255,0.03);
          border: 1px solid #334155;
          border-radius: 12px;
          padding: 12px 4px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          cursor: grab;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .library-item:hover { 
          background: rgba(255,255,255,0.08); 
          transform: translateY(-3px); 
          border-color: #fbbf24; 
          box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        }
        .item-icon { font-size: 24px; }
        .item-label { font-size: 11px; color: #e2e8f0; font-weight: 500; }
        
        .properties-panel { 
          margin-top: auto; 
          background: #1e293b; 
          padding: 12px; 
          border-radius: 12px; 
          border: 1px solid #334155;
          animation: slideUp 0.3s ease-out;
        }
        @keyframes slideUp { from { transform: translateY(10px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        
        .prop-row { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
        .prop-row label { font-size: 11px; color: #94a3b8; }
        
        .action-btn {
          display: flex; align-items: center; justify-content: center; gap: 6px;
          padding: 6px 12px; border-radius: 8px; border: 1px solid #334155;
          background: rgba(255,255,255,0.04); color: #f8fafc; font-size: 12px;
          cursor: pointer; transition: all 0.2s;
          font-weight: 500;
        }
        .action-btn:hover { background: rgba(255,255,255,0.08); border-color: #475569; }
        .action-btn.delete { color: #ef4444; border-color: rgba(239, 68, 68, 0.2); }
        .action-btn.delete:hover { background: rgba(239, 68, 68, 0.1); }
        
        .btn-save {
          background: var(--primary, #fbbf24);
          color: #000;
          padding: 8px 16px;
          border-radius: 10px;
          border: none;
          font-weight: 600;
          font-size: 13px;
          display: flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .btn-save:hover { background: #f59e0b; transform: scale(1.02); }
        
        .floors-container { display: flex; align-items: center; padding: 0 4px; }
        .btn-floor {
          padding: 6px 14px;
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          border-radius: 8px;
          transition: all 0.2s;
        }
        .btn-floor:hover { color: #fff; background: rgba(255,255,255,0.03); }
        .btn-floor.active { color: var(--primary, #fbbf24); background: rgba(251, 191, 36, 0.1); font-weight: 600; }
        .btn-floor.add { color: #475569; }
        .btn-floor.add:hover { color: var(--primary, #fbbf24); }
      `}</style>
    </div>
  );
};

const ToolBtn = ({ id, icon, active, set, tip }) => (
  <button 
    className={`tool-btn ${active ? 'active' : ''}`}
    onClick={() => set(id)}
    title={tip}
  >
    {icon}
  </button>
);

export default PlanCanvas;
