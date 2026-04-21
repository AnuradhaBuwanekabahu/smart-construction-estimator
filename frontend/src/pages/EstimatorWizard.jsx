import React, { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Upload, Edit3, Loader2, CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react';
import PlanCanvas from '../components/PlanCanvas';
import { calculateTotalEstimate } from '../utils/estimatorLogic';

const ROOM_TYPES = [
  { key: 'bedroom',    labelEn: 'Bedroom',     labelSi: 'නිදන කාමරය',   icon: '🛏️' },
  { key: 'bathroom',   labelEn: 'Bathroom',    labelSi: 'නාන කාමරය',    icon: '🚿' },
  { key: 'living_room',labelEn: 'Living Room', labelSi: 'සාලය',          icon: '🛋️' },
  { key: 'kitchen',    labelEn: 'Kitchen',     labelSi: 'කුස්සිය',       icon: '🍳' },
  { key: 'dining',     labelEn: 'Dining Room', labelSi: 'කෑම කාමරය',    icon: '🪑' },
  { key: 'verandah',   labelEn: 'Verandah',    labelSi: 'වෙරන්ඩාව',      icon: '🌿' },
  { key: 'garage',     labelEn: 'Garage',      labelSi: 'ගරාජය',         icon: '🚗' },
  { key: 'store',      labelEn: 'Store Room',  labelSi: 'ගබඩා  කාමරය',  icon: '📦' },
];

const ROOM_COLORS = [
  'rgba(59,130,246,0.5)',
  'rgba(16,185,129,0.5)',
  'rgba(245,158,11,0.5)',
  'rgba(239,68,68,0.5)',
  'rgba(168,85,247,0.5)',
  'rgba(20,184,166,0.5)',
  'rgba(249,115,22,0.5)',
  'rgba(236,72,153,0.5)',
];

const GRID = 20;

// ── Mini canvas preview of a single room highlighted ─────────────────────────
const RoomPreview = ({ allObjects, highlightId }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    // Compute bounding box of all rooms
    const rooms = allObjects.filter(o => o.type === 'room');
    if (rooms.length === 0) return;

    const minX = Math.min(...rooms.map(r => r.x)) - GRID;
    const minY = Math.min(...rooms.map(r => r.y)) - GRID;
    const maxX = Math.max(...rooms.map(r => r.x + r.w)) + GRID;
    const maxY = Math.max(...rooms.map(r => r.y + r.h)) + GRID;
    const scaleX = W / (maxX - minX);
    const scaleY = H / (maxY - minY);
    const scale = Math.min(scaleX, scaleY) * 0.9;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-(minX + maxX) / 2, -(minY + maxY) / 2);

    rooms.forEach(r => {
      const isHighlighted = r.id === highlightId;
      ctx.fillStyle = isHighlighted ? 'rgba(251,191,36,0.35)' : 'rgba(30,41,59,0.8)';
      ctx.strokeStyle = isHighlighted ? '#fbbf24' : '#334155';
      ctx.lineWidth = isHighlighted ? 3 : 1.5;
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.fill();
      ctx.stroke();

      if (r.label) {
        ctx.fillStyle = isHighlighted ? '#000' : '#475569';
        ctx.font = `bold ${14 / scale}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
      }

      if (isHighlighted) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = `bold ${12 / scale}px Inter`;
        ctx.textAlign = 'center';
        ctx.fillText('?', r.x + r.w / 2, r.y + r.h / 2 + (r.label ? 16 / scale : 0));
      }
    });

    ctx.restore();
  }, [allObjects, highlightId]);

  return (
    <canvas
      ref={canvasRef}
      width={340}
      height={260}
      style={{ borderRadius: '12px', border: '2px solid var(--border)', maxWidth: '100%' }}
    />
  );
};

// ── Main Wizard ───────────────────────────────────────────────────────────────
const EstimatorWizard = () => {
  const { t, lang } = useLanguage();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [planSource, setPlanSource] = useState(null);

  // Raw drawn objects from canvas
  const [drawnObjects, setDrawnObjects] = useState([]);
  const [planBackgroundImage, setPlanBackgroundImage] = useState(null);
  const [initialPlanObjects, setInitialPlanObjects] = useState(null);

  // Step 3: room identification state
  const [identifyQueue, setIdentifyQueue] = useState([]); // rooms waiting for id
  const [identifyIdx, setIdentifyIdx] = useState(0);
  const [identifiedRooms, setIdentifiedRooms] = useState([]); // rooms with type assigned

  // Step 4: room configuration
  const [rooms, setRooms] = useState([]);
  const [structuralCounts, setStructuralCounts] = useState({ stairs: 0, sanitary: 0 });
  const [estimateData, setEstimateData] = useState(null);

  // ── Step 1 → 2 ──────────────────────────────────────────────────────────
  const handleSourceSelect = (source) => {
    setPlanSource(source);
    setStep(2);
  };

  // ── Step 2 → 3 (after canvas/upload) ──────────────────────────────────
  const handlePlanComplete = (data) => {
    setLoading(true);

    let roomShapes = [];

    if (data?.objects?.length > 0) {
      // User drew rooms on canvas
      const drawn = data.objects.filter(o => o.type === 'room');
      roomShapes = drawn.map((r, i) => ({
        ...r,
        id: i + 1,
        canvasColor: ROOM_COLORS[i % ROOM_COLORS.length],
        doors: data.objects.filter(o => o.type === 'door').length,
        windows: data.objects.filter(o => o.type === 'window').length,
      }));
      setDrawnObjects(data.objects);
      
      // Count structural items for costing
      const stairs = data.objects.filter(o => o.type === 'furniture' && o.itemType === 'stairs').length;
      const sanitary = data.objects.filter(o => o.type === 'furniture' && ['toilet', 'bathtub', 'sink'].includes(o.itemType)).length;
      setStructuralCounts({ stairs, sanitary });
    }

    setTimeout(() => {
      setIdentifyQueue(roomShapes);
      setIdentifyIdx(0);
      setIdentifiedRooms([]);
      setLoading(false);
      setStep(3);
    }, 1000);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      setPlanBackgroundImage(dataUrl);
      
      const img = new Image();
      img.onload = async () => {
        const iw = img.width;
        const ih = img.height;
        const maxW = 600;
        const sc = Math.min(maxW / iw, maxW / ih, 1);
        const drawW = iw * sc;
        const drawH = ih * sc;

        try {
          const formData = new FormData();
          formData.append('planImage', file);

          const res = await fetch('http://localhost:5000/api/analyze', {
            method: 'POST',
            body: formData
          });
          const data = await res.json();

          if (data.success && data.objects) {
            const scaledObjects = data.objects.map((o, idx) => {
              let base = { ...o, id: o.id || Date.now() + idx };
              if (o.type === 'room') {
                base.x = 50 + o.x * drawW;
                base.y = 50 + o.y * drawH;
                base.w = o.w * drawW;
                base.h = o.h * drawH;
                base.color = ROOM_COLORS[idx % ROOM_COLORS.length];
              } else if (o.type === 'door' || o.type === 'window') {
                base.x = 50 + o.x * drawW;
                base.y = 50 + o.y * drawH;
                base.size = o.size || (o.type === 'door' ? 40 : 60);
              } else if (o.type === 'wall') {
                base.x1 = 50 + o.x1 * drawW;
                base.y1 = 50 + o.y1 * drawH;
                base.x2 = 50 + o.x2 * drawW;
                base.y2 = 50 + o.y2 * drawH;
              }
              return base;
            });
            setInitialPlanObjects(scaledObjects);
          } else {
            setInitialPlanObjects([]);
          }
        } catch (err) {
          console.error(err);
          setInitialPlanObjects([]);
        }

        setLoading(false);
        setPlanSource('draw'); // switch to draw mode with background image
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  // ── Step 3: User picks room type for current room ────────────────────
  const handleRoomTypeSelect = (typeKey) => {
    const currentRoom = identifyQueue[identifyIdx];
    const updated = {
      ...currentRoom,
      type: typeKey,
      label: ROOM_TYPES.find(r => r.key === typeKey)?.labelEn || typeKey,
      area: Math.max(10, Math.round(Math.abs(currentRoom.w || 200) / GRID * 1.5 * Math.abs(currentRoom.h || 150) / GRID * 1.5)),
      hasTiles: ['bathroom', 'kitchen'].includes(typeKey),
      wallType: 'bricks_9inch',
    };

    const newIdentified = [...identifiedRooms, updated];
    setIdentifiedRooms(newIdentified);

    if (identifyIdx + 1 < identifyQueue.length) {
      setIdentifyIdx(identifyIdx + 1);
    } else {
      // All rooms identified — move to config
      setRooms(newIdentified);
      setStep(4);
    }
  };

  // ── Step 4: Update room config ─────────────────────────────────────────
  const updateRoom = (id, field, value) => {
    setRooms(rooms.map(r => r.id === id ? { ...r, [field]: value } : r));
  };

  // ── Step 5: Calculate ─────────────────────────────────────────────────
  const handleFinalCalculate = () => {
    const result = calculateTotalEstimate(rooms, structuralCounts);
    setEstimateData(result);
    setStep(5);
  };

  // ── Current room being identified ──────────────────────────────────────
  const currentIdentifyRoom = identifyQueue[identifyIdx];

  return (
    <div className="animate-fade-in" style={{ padding: '2rem 0' }}>

      {/* Progress Stepper */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '3rem', gap: '1.5rem', flexWrap: 'wrap' }}>
        <StepperItem num={1} label={t('step_upload')} active={step >= 1} current={step === 1} />
        <StepLine active={step >= 2} />
        <StepperItem num={2} label={t('step_analyze')} active={step >= 2} current={step === 2} />
        <StepLine active={step >= 3} />
        <StepperItem num={3} label={lang === 'si' ? 'කාමර හඳුනා ගැනීම' : 'Identify Rooms'} active={step >= 3} current={step === 3} />
        <StepLine active={step >= 4} />
        <StepperItem num={4} label={t('step_config')} active={step >= 4} current={step === 4} />
        <StepLine active={step >= 5} />
        <StepperItem num={5} label={t('step_report')} active={step >= 5} current={step === 5} />
      </div>

      <div style={{ maxWidth: '960px', margin: '0 auto' }}>

        {/* Loading */}
        {loading && (
          <div style={{ textAlign: 'center', padding: '4rem' }}>
            <Loader2 size={48} color="var(--primary)" style={{ margin: '0 auto', animation: 'spin 1s linear infinite' }} />
            <h3 style={{ marginTop: '1rem' }}>
              {lang === 'si' ? 'ඔබේ සැලැස්ම විශ්ලේෂණය කරමින්...' : 'Analyzing your plan...'}
            </h3>
            <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {/* Step 1: Source Selection */}
        {!loading && step === 1 && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
            <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', cursor: 'pointer', transition: 'transform 0.2s' }}
              onClick={() => handleSourceSelect('upload')}
              onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-4px)'}
              onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}>
              <Upload size={52} color="var(--primary)" style={{ marginBottom: '1.2rem' }} />
              <h3 style={{ marginBottom: '0.5rem' }}>{t('upload_plan')}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                {lang === 'si' ? 'ඔබේ නිවසේ සැලැස්ම ඡායාරූපයක් ඇතුළත් කරන්න' : 'Upload a photo of your house plan'}
              </p>
            </div>
            <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', cursor: 'pointer', transition: 'transform 0.2s' }}
              onClick={() => handleSourceSelect('draw')}
              onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-4px)'}
              onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}>
              <Edit3 size={52} color="var(--primary)" style={{ marginBottom: '1.2rem' }} />
              <h3 style={{ marginBottom: '0.5rem' }}>{t('draw_plan')}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                {lang === 'si' ? 'ඔබේ සැලැස්ම අඳිමින් කාමර එකතු කරන්න' : 'Sketch rooms on our digital canvas'}
              </p>
            </div>
          </div>
        )}

        {/* Step 2: Draw or Upload */}
        {!loading && step === 2 && (
          <div>
            {planSource === 'draw' ? (
              <div className="glass-card" style={{ padding: 0, height: '580px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <PlanCanvas onSave={handlePlanComplete} backgroundImage={planBackgroundImage} initialObjects={initialPlanObjects} />
              </div>
            ) : (
              <div className="glass-card" style={{ padding: '4rem', textAlign: 'center' }}>
                <Upload size={60} color="var(--primary)" style={{ marginBottom: '1.5rem' }} />
                <h3 style={{ marginBottom: '1rem' }}>
                  {lang === 'si' ? 'ඔබේ සැලැස්ම ඡායාරූපය තෝරන්න' : 'Select Your Plan Image'}
                </h3>
                <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', fontSize: '0.9rem' }}>
                  {lang === 'si' ? 'JPG, PNG, PDF ගොනු සඳහා සහය දක්වයි' : 'Supports JPG, PNG, PDF files'}
                </p>
                <input type="file" id="planUpload" hidden accept="image/*,.pdf"
                  onChange={handleFileUpload} />
                <label htmlFor="planUpload" className="btn-primary" style={{ cursor: 'pointer', fontSize: '1rem' }}>
                  📂 &nbsp; {lang === 'si' ? 'ගොනුව තෝරන්න' : 'Choose File'}
                </label>
                <div style={{ marginTop: '2.5rem' }}>
                  <button className="btn-outline" onClick={() => setStep(1)}>
                    <ArrowLeft size={16} /> {t('back')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Room Identification (one by one) */}
        {!loading && step === 3 && currentIdentifyRoom && (
          <div className="animate-fade-in">
            {/* Progress within step 3 */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginBottom: '2rem' }}>
              {identifyQueue.map((_, i) => (
                <div key={i} style={{
                  width: '10px', height: '10px', borderRadius: '50%',
                  background: i < identifyIdx ? 'var(--success)' : i === identifyIdx ? 'var(--primary)' : 'var(--border)',
                  transition: 'background 0.3s'
                }} />
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', alignItems: 'start' }}>
              
              {/* Left: mini floor plan preview highlighting current room */}
              <div className="glass-card" style={{ padding: '1.5rem', textAlign: 'center' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '1rem' }}>
                  {lang === 'si' ? 'ඔබේ සැලැස්ම' : 'Your Floor Plan'}
                </p>
                <RoomPreview
                  allObjects={drawnObjects.filter(o => o.type === 'room')}
                  highlightId={currentIdentifyRoom.id}
                />
                <div style={{
                  marginTop: '1rem', padding: '8px 16px',
                  background: 'rgba(251,191,36,0.15)', borderRadius: '8px',
                  border: '1px solid rgba(251,191,36,0.3)',
                  display: 'inline-block'
                }}>
                  <span style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '0.85rem' }}>
                    ⬆ {lang === 'si' ? 'ඉහත උද්දීපනය කළ කාමරය' : 'Highlighted room above'}
                  </span>
                </div>
              </div>

              {/* Right: question */}
              <div className="glass-card" style={{ padding: '2rem' }}>
                <div style={{ marginBottom: '1.5rem' }}>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    {lang === 'si' ? `කාමරය ${identifyIdx + 1} / ${identifyQueue.length}` : `Room ${identifyIdx + 1} of ${identifyQueue.length}`}
                  </p>
                  <h2 style={{ marginTop: '0.5rem', lineHeight: 1.3 }}>
                    {lang === 'si'
                      ? 'ඉහත උද්දීපනය කළ ප්‍රදේශය කුමන කාමරයද?'
                      : 'What is this highlighted room?'}
                  </h2>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  {ROOM_TYPES.map(rt => (
                    <button
                      key={rt.key}
                      onClick={() => handleRoomTypeSelect(rt.key)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        padding: '12px 16px', borderRadius: '12px',
                        border: '1px solid var(--border)',
                        background: 'rgba(255,255,255,0.04)',
                        color: 'var(--text-main)', cursor: 'pointer',
                        fontFamily: 'inherit', fontSize: '0.9rem', fontWeight: 500,
                        transition: 'all 0.2s', textAlign: 'left'
                      }}
                      onMouseEnter={e => {
                        e.currentTarget.style.background = 'rgba(251,191,36,0.1)';
                        e.currentTarget.style.borderColor = 'var(--primary)';
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
                        e.currentTarget.style.borderColor = 'var(--border)';
                      }}
                    >
                      <span style={{ fontSize: '1.4rem' }}>{rt.icon}</span>
                      <div>
                        <div style={{ fontWeight: 600 }}>{rt.labelEn}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{rt.labelSi}</div>
                      </div>
                    </button>
                  ))}
                </div>

                {identifyIdx > 0 && (
                  <button className="btn-outline" style={{ marginTop: '1.5rem', width: '100%' }}
                    onClick={() => {
                      setIdentifyIdx(identifyIdx - 1);
                      setIdentifiedRooms(identifiedRooms.slice(0, -1));
                    }}>
                    <ArrowLeft size={14} /> {t('back')}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Room Configuration */}
        {!loading && step === 4 && (
          <div className="glass-card animate-fade-in" style={{ padding: '2rem' }}>
            <h2 style={{ marginBottom: '0.5rem' }}>{t('step_config')}</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', fontSize: '0.9rem' }}>
              {lang === 'si'
                ? 'සෑම කාමරයකම ද්‍රව්‍ය සහ ලක්ෂණ සකසන්න'
                : 'Configure materials and features for each room'}
            </p>

            {rooms.map((room, idx) => {
              const roomType = ROOM_TYPES.find(r => r.key === room.type);
              return (
                <div key={room.id} style={{
                  background: 'rgba(255,255,255,0.03)', padding: '1.5rem',
                  borderRadius: '12px', marginBottom: '1rem',
                  border: '1px solid var(--border)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '1.5rem' }}>{roomType?.icon || '🏠'}</span>
                      <div>
                        <h4 style={{ color: 'var(--primary)', margin: 0 }}>{roomType?.labelEn || room.type}</h4>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{roomType?.labelSi}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <label style={{ fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
                        {lang === 'si' ? 'ක්ෂේත්‍රය (sqft):' : 'Area (sqft):'}
                      </label>
                      <input type="number" value={room.area}
                        onChange={e => updateRoom(room.id, 'area', e.target.value)}
                        style={{ width: '80px', display: 'inline-block' }} />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                    <div>
                      <label>{t('tiles_needed')}</label>
                      <select value={room.hasTiles}
                        onChange={e => updateRoom(room.id, 'hasTiles', e.target.value === 'true')}>
                        <option value="true">{t('yes')}</option>
                        <option value="false">{t('no')}</option>
                      </select>
                    </div>
                    <div>
                      <label>{t('wall_type')}</label>
                      <select value={room.wallType}
                        onChange={e => updateRoom(room.id, 'wallType', e.target.value)}>
                        <option value="bricks_9inch">{t('bricks_9inch')}</option>
                        <option value="blocks_4inch">{t('blocks_4inch')}</option>
                      </select>
                    </div>
                    <div>
                      <label>{lang === 'si' ? 'ලී වර්ගය' : 'Wood Type'}</label>
                      <select value={room.woodType || 'jak'}
                        onChange={e => updateRoom(room.id, 'woodType', e.target.value)}>
                        <option value="jak">Jak (ගෙඩි ගස)</option>
                        <option value="teak">Teak (තේක්ක)</option>
                        <option value="mahogany">Mahogany (මහෝගනි)</option>
                        <option value="pine">Pine (පයින්)</option>
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem' }}>
                      <div style={{ flex: 1 }}>
                        <label>{lang === 'si' ? 'දොරවල්' : 'Doors'}</label>
                        <input type="number" min="0" value={room.doors || 1}
                          onChange={e => updateRoom(room.id, 'doors', parseInt(e.target.value) || 0)} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label>{lang === 'si' ? 'ජනෙල්' : 'Windows'}</label>
                        <input type="number" min="0" value={room.windows || 1}
                          onChange={e => updateRoom(room.id, 'windows', parseInt(e.target.value) || 0)} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'space-between' }}>
              <button className="btn-outline" onClick={() => { setIdentifyIdx(identifyQueue.length - 1); setStep(3); }}>
                <ArrowLeft size={16} /> {t('back')}
              </button>
              <button className="btn-primary" onClick={handleFinalCalculate}>
                {t('calculate')} <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Step 5: Final Report */}
        {!loading && step === 5 && estimateData && (
          <div className="glass-card animate-fade-in" style={{ padding: '2.5rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <CheckCircle2 color="var(--success)" size={52} style={{ margin: '0 auto' }} />
              <h1 style={{ marginTop: '1rem' }}>{t('estimate_summary')}</h1>
              <p style={{ color: 'var(--text-muted)' }}>{t('sri_lanka_standard')}</p>
            </div>

            {/* Room breakdown */}
            <div style={{ marginBottom: '2rem' }}>
              <h3 style={{ marginBottom: '1rem', color: 'var(--primary)' }}>
                {lang === 'si' ? 'කාමර සාරාංශය' : 'Room Summary'}
              </h3>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {rooms.map(r => {
                  const rt = ROOM_TYPES.find(x => x.key === r.type);
                  return (
                    <div key={r.id} style={{
                      background: 'rgba(255,255,255,0.05)', borderRadius: '10px',
                      padding: '10px 16px', border: '1px solid var(--border)',
                      display: 'flex', alignItems: 'center', gap: '8px'
                    }}>
                      <span>{rt?.icon}</span>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{rt?.labelEn}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.area} sqft</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <table>
              <thead>
                <tr style={{ background: 'rgba(251,191,36,0.1)', textAlign: 'left' }}>
                  <th>{t('material')}</th>
                  <th>{t('quantity')}</th>
                  <th>{t('unit')}</th>
                  <th style={{ textAlign: 'right' }}>{t('est_cost')}</th>
                </tr>
              </thead>
              <tbody>
                <TableRow label={t('cement')} val={estimateData.quantities.cement} unit={lang === 'si' ? 'බෑග්' : 'Bags'} cost={estimateData.costs.cement} />
                <TableRow label={t('sand')} val={estimateData.quantities.sand} unit={lang === 'si' ? 'කියුබ්' : 'Cubes'} cost={estimateData.costs.sand} />
                <TableRow label={t('metal')} val={estimateData.quantities.metal} unit={lang === 'si' ? 'කියුබ්' : 'Cubes'} cost={estimateData.costs.metal} />
                <TableRow label={t('iron')} val={estimateData.quantities.iron_total} unit="Kg" cost={estimateData.costs.iron} />
                <TableRow label={t('bricks')} val={estimateData.quantities.bricks} unit={lang === 'si' ? 'ගල්' : 'Pcs'} cost={estimateData.costs.bricks} />
                <TableRow label={t('tiles')} val={estimateData.quantities.tiles} unit="Sqft" cost={estimateData.costs.tiles} />
                <TableRow label={lang === 'si' ? 'ලී වැඩ' : 'Wood Work'} val="-" unit={lang === 'si' ? 'කට්ටලය' : 'Set'} cost={estimateData.costs.wood} />
                {estimateData.quantities.stairs > 0 && (
                  <TableRow label={lang === 'si' ? 'පඩිපෙළ' : 'Staircase'} val={estimateData.quantities.stairs} unit={lang === 'si' ? 'ඒකක' : 'Unit'} cost={estimateData.costs.stairs} />
                )}
                {estimateData.quantities.sanitary > 0 && (
                  <TableRow label={lang === 'si' ? 'සනීපාරක්ෂක කට්ටල' : 'Sanitary Fixtures'} val={estimateData.quantities.sanitary} unit={lang === 'si' ? 'ඒකක' : 'Unit'} cost={estimateData.costs.sanitary} />
                )}
              </tbody>
            </table>

            <div style={{
              marginTop: '2rem', padding: '1.5rem',
              background: 'rgba(251,191,36,0.12)', borderRadius: '12px',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              border: '1px solid rgba(251,191,36,0.3)'
            }}>
              <h2 style={{ margin: 0 }}>{t('total_cost')}</h2>
              <h1 style={{ color: 'var(--primary)', margin: 0 }}>
                Rs. {Math.round(estimateData.grandTotal).toLocaleString()}
              </h1>
            </div>

            <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'center', gap: '1rem' }}>
              <button className="btn-outline" onClick={() => window.print()}>
                🖨️ {lang === 'si' ? 'වාර්තාව මුද්‍රණය' : 'Print Report'}
              </button>
              <button className="btn-primary" onClick={() => {
                setStep(1); setRooms([]); setEstimateData(null);
                setIdentifyQueue([]); setIdentifiedRooms([]); setIdentifyIdx(0);
              }}>
                + {lang === 'si' ? 'නව ඇස්තමේන්තුවක්' : 'New Estimate'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ── Helper Components ─────────────────────────────────────────────────────────
const StepperItem = ({ num, label, active, current }) => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: active ? 1 : 0.35 }}>
    <div style={{
      width: '34px', height: '34px', borderRadius: '50%',
      background: current ? 'var(--primary)' : (active ? 'var(--success)' : 'var(--border)'),
      color: current ? '#000' : '#fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 'bold', marginBottom: '0.4rem',
      boxShadow: current ? '0 0 0 4px rgba(251,191,36,0.25)' : 'none',
      transition: 'all 0.3s'
    }}>
      {active && !current ? <CheckCircle2 size={16} /> : num}
    </div>
    <span style={{ fontSize: '0.75rem', fontWeight: current ? 700 : 400, textAlign: 'center', maxWidth: '80px' }}>{label}</span>
  </div>
);

const StepLine = ({ active }) => (
  <div style={{
    flex: 1, height: '2px', background: active ? 'var(--success)' : 'var(--border)',
    alignSelf: 'center', minWidth: '20px', maxWidth: '60px',
    transition: 'background 0.4s', borderRadius: '2px', marginBottom: '20px'
  }} />
);

const TableRow = ({ label, val, unit, cost }) => (
  <tr>
    <td style={{ fontWeight: 500 }}>{label}</td>
    <td>{val}</td>
    <td style={{ color: 'var(--text-muted)' }}>{unit}</td>
    <td style={{ textAlign: 'right', color: 'var(--primary)', fontWeight: 600 }}>
      Rs. {Number(cost).toLocaleString()}
    </td>
  </tr>
);

export default EstimatorWizard;
