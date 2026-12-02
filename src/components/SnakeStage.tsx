import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Repeat,
  Ban,
  CheckCircle2,
  X,
} from 'lucide-react';
import { DrawPhase, DrawResult, DrawSettings, Participant } from '../types';
import { soundEngine } from '../utils/sound';

interface SnakeStageProps {
  participants: Participant[];
  eligibleParticipants: Participant[];
  results: DrawResult[];
  settings: DrawSettings;
  phase: DrawPhase;
  activeWinner: Participant | null;
  latestResult: DrawResult | null;
  onStartDraw: () => void;
  onCompleteDraw: () => void;
  onDismissReveal: () => void;
  onToggleSetting: (key: keyof DrawSettings) => void;
  onResetSession: () => void;
}

interface SwarmSlot {
  participant: Participant;
  xPercent: number;
  row: 0 | 1;
  bodyColor: string;
  bellyColor: string;
  patternColor: string;
  shirtColor: string;
  accentColor: string;
  pantsColor: string;
  hairColor: string;
  skinColor: string;
  hasHat: boolean;
  hasShades: boolean;
  facingLeft: boolean;
}

const SNAKE_PALETTES = [
  { body: '#10B981', belly: '#A7F3D0', pattern: '#065F46' },
  { body: '#F59E0B', belly: '#FDE68A', pattern: '#92400E' },
  { body: '#0EA5E9', belly: '#BAE6FD', pattern: '#075985' },
  { body: '#F43F5E', belly: '#FECDD3', pattern: '#9F1239' },
  { body: '#8B5CF6', belly: '#DDD6FE', pattern: '#5B21B6' },
  { body: '#14B8A6', belly: '#99F6E4', pattern: '#115E59' },
];

const HUMAN_PALETTES = [
  { shirt: '#DC2626', accent: '#FDE047', pants: '#0F172A', hair: '#1E293B', skin: '#FDBA74' },
  { shirt: '#2563EB', accent: '#E2E8F0', pants: '#1E293B', hair: '#78350F', skin: '#FED7AA' },
  { shirt: '#7C3AED', accent: '#FBBF24', pants: '#0F172A', hair: '#0F172A', skin: '#FDBA74' },
  { shirt: '#DB2777', accent: '#FDE047', pants: '#1E1B4B', hair: '#451A03', skin: '#FED7AA' },
  { shirt: '#059669', accent: '#FEF08A', pants: '#1F2937', hair: '#1E293B', skin: '#FDBA74' },
  { shirt: '#0F172A', accent: '#F59E0B', pants: '#0F172A', hair: '#713F12', skin: '#FED7AA' },
];

const STAGE_BOKEH = [
  { x: 140, y: 118, r: 2.2, color: '#FDE047', dur: '3.6s', delay: '0s' },
  { x: 230, y: 168, r: 1.6, color: '#A78BFA', dur: '4.4s', delay: '0.6s' },
  { x: 318, y: 98, r: 2.0, color: '#38BDF8', dur: '3.9s', delay: '1.1s' },
  { x: 420, y: 144, r: 1.8, color: '#FDE68A', dur: '4.8s', delay: '0.3s' },
  { x: 500, y: 92, r: 2.5, color: '#FBBF24', dur: '3.2s', delay: '0.9s' },
  { x: 590, y: 148, r: 1.8, color: '#34D399', dur: '4.1s', delay: '1.4s' },
  { x: 685, y: 102, r: 2.1, color: '#38BDF8', dur: '3.7s', delay: '0.4s' },
  { x: 775, y: 162, r: 1.7, color: '#F472B6', dur: '4.5s', delay: '1.2s' },
  { x: 860, y: 118, r: 2.2, color: '#FDE047', dur: '3.5s', delay: '0.8s' },
];

const STAGE_FOOTLIGHTS = [150, 265, 380, 500, 620, 735, 850];

const EMERGENCE_SPARKLES = [
  { left: '-22px', delay: '0s', sx: '-14px', color: '#FDE047' },
  { left: '4px', delay: '0.22s', sx: '-6px', color: '#34D399' },
  { left: '28px', delay: '0.45s', sx: '4px', color: '#FEF08A' },
  { left: '52px', delay: '0.12s', sx: '14px', color: '#FBBF24' },
  { left: '-10px', delay: '0.68s', sx: '-10px', color: '#6EE7B7' },
  { left: '40px', delay: '0.55s', sx: '12px', color: '#FFFBEB' },
  { left: '16px', delay: '0.85s', sx: '-4px', color: '#FDE047' },
  { left: '60px', delay: '0.35s', sx: '18px', color: '#34D399' },
];

const DRAW_DURATION_MS = 10000;

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const SnakeStage: React.FC<SnakeStageProps> = ({
  participants,
  eligibleParticipants,
  results,
  settings,
  phase,
  activeWinner,
  latestResult,
  onStartDraw,
  onCompleteDraw,
  onDismissReveal,
  onToggleSetting,
  onResetSession,
}) => {
  const [beamX, setBeamX] = useState(50);
  const [timeLeftMs, setTimeLeftMs] = useState(DRAW_DURATION_MS);
  const [morphProgress, setMorphProgress] = useState(0); // 0 = human, 1 = snake
  const [spotlightProgress, setSpotlightProgress] = useState(0); // 0..1
  const [snakeSwayDeg, setSnakeSwayDeg] = useState(0);
  const [beamOpacity, setBeamOpacity] = useState(0.24);
  const [internalStagePhase, setInternalStagePhase] = useState<DrawPhase>('IDLE');

  const rafRef = useRef<number | null>(null);
  const lastSoundStepRef = useRef<number>(-1);
  const awakeningSoundPlayedRef = useRef(false);
  const morphBurstFiredRef = useRef(false);
  const ascensionSoundPlayedRef = useRef(false);
  const secondHissPlayedRef = useRef(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onCompleteDraw);
  onCompleteRef.current = onCompleteDraw;

  const swarmSlots = useMemo<SwarmSlot[]>(() => {
    const sourcePool =
      eligibleParticipants.length > 0 ? eligibleParticipants : participants;
    const maxDisplay = 22;

    let displayList: Participant[] = [];
    if (sourcePool.length <= maxDisplay) {
      displayList = [...sourcePool];
    } else {
      const step = sourcePool.length / maxDisplay;
      const pickedIds = new Set<string>();
      for (let i = 0; i < maxDisplay; i++) {
        const item = sourcePool[Math.floor(i * step)];
        if (item && !pickedIds.has(item.id)) {
          displayList.push(item);
          pickedIds.add(item.id);
        }
      }
      if (activeWinner && !pickedIds.has(activeWinner.id)) {
        displayList[Math.floor(displayList.length / 2)] = activeWinner;
      }
    }

    const total = displayList.length;
    return displayList.map((p, idx) => {
      const ratio = total <= 1 ? 0.5 : idx / (total - 1);
      const xPercent = 9 + ratio * 82;
      const row: 0 | 1 = idx % 2 === 0 ? 1 : 0;
      const palette = SNAKE_PALETTES[idx % SNAKE_PALETTES.length];
      const human = HUMAN_PALETTES[idx % HUMAN_PALETTES.length];
      return {
        participant: p,
        xPercent,
        row,
        bodyColor: palette.body,
        bellyColor: palette.belly,
        patternColor: palette.pattern,
        shirtColor: human.shirt,
        accentColor: human.accent,
        pantsColor: human.pants,
        hairColor: human.hair,
        skinColor: human.skin,
        hasHat: idx % 2 === 0,
        hasShades: idx % 3 === 0,
        facingLeft: idx % 3 === 0,
      };
    });
  }, [eligibleParticipants, participants, activeWinner]);

  const winnerSlot = useMemo(() => {
    if (!activeWinner) return null;
    return swarmSlots.find((s) => s.participant.id === activeWinner.id) ?? null;
  }, [swarmSlots, activeWinner]);

  // Exact 10.0-second (10000ms) Human -> Snake Light Transformation Timeline
  useEffect(() => {
    if (phase !== 'SCANNING' || !activeWinner) {
      if (phase === 'IDLE') {
        setInternalStagePhase('IDLE');
        setTimeLeftMs(DRAW_DURATION_MS);
        setMorphProgress(0);
        setSpotlightProgress(0);
        setSnakeSwayDeg(0);
        setBeamOpacity(0.22);
      } else if (phase === 'REVEALED') {
        setInternalStagePhase('REVEALED');
        setTimeLeftMs(0);
        setMorphProgress(1);
        setSpotlightProgress(1);
        setSnakeSwayDeg(0);
        setBeamOpacity(0.35);
      }
      return;
    }

    const targetX = winnerSlot ? winnerSlot.xPercent : 50;
    const startX = beamX;
    const startTime = performance.now();
    lastSoundStepRef.current = -1;
    awakeningSoundPlayedRef.current = false;
    morphBurstFiredRef.current = false;
    ascensionSoundPlayedRef.current = false;
    secondHissPlayedRef.current = false;
    completedRef.current = false;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const remaining = Math.max(0, DRAW_DURATION_MS - elapsed);
      setTimeLeftMs(remaining);

      if (elapsed < 5200) {
        // Phase 1 (0.0s -> 5.2s): Golden Ray scans the humans on the farm
        setInternalStagePhase('SCANNING');
        const t = elapsed / 5200;
        const sweepAngle = t * Math.PI * 5.0;
        const nextX = 50 + Math.sin(sweepAngle + (startX - 50) * 0.03) * 38;

        setBeamX(nextX);
        setBeamOpacity(0.42 + Math.sin(elapsed * 0.012) * 0.1);
        setMorphProgress(0);
        setSpotlightProgress(0);
        setSnakeSwayDeg(0);

        const soundStep = Math.floor(elapsed / 360);
        if (soundStep > lastSoundStepRef.current) {
          lastSoundStepRef.current = soundStep;
          if (settings.soundEnabled) {
            soundEngine.playScanPulse(soundStep);
          }
        }
      } else if (elapsed < 7200) {
        // Phase 2 (5.2s -> 7.2s): Light hits! Human transforms into a snake
        setInternalStagePhase('AWAKENING');
        if (!awakeningSoundPlayedRef.current) {
          awakeningSoundPlayedRef.current = true;
          if (settings.soundEnabled) {
            soundEngine.playAwakeningChime();
          }
        }

        const rawT = (elapsed - 5200) / 2000;
        const moveT = easeOutCubic(Math.min(1, rawT * 2.2));
        const sweepEnd = 50 + Math.sin(Math.PI * 5.0 + (startX - 50) * 0.03) * 38;
        const nextX = sweepEnd + (targetX - sweepEnd) * moveT;

        setBeamX(nextX);
        setBeamOpacity(0.78 + rawT * 0.22);
        const mProg = Math.min(1, rawT * 1.15);
        setMorphProgress(mProg);
        setSpotlightProgress(0);
        setSnakeSwayDeg(Math.sin(rawT * Math.PI * 3) * 6);

        // Fire dramatic spark burst + snake hiss right as the snake emerges!
        if (mProg >= 0.42 && !morphBurstFiredRef.current) {
          morphBurstFiredRef.current = true;
          if (settings.soundEnabled) {
            soundEngine.playSnakeHiss();
          }
          try {
            confetti({
              particleCount: 42,
              spread: 65,
              startVelocity: 26,
              origin: { y: 0.72, x: Math.min(0.85, Math.max(0.15, targetX / 100)) },
              colors: ['#FDE047', '#10B981', '#FBBF24', '#FFFFFF'],
              disableForReducedMotion: true,
            });
          } catch {
            // Ignore confetti errors
          }
        }
      } else if (elapsed < DRAW_DURATION_MS) {
        // Phase 3 (7.2s -> 10.0s): Transformed snake shines prominently in the spotlight
        setInternalStagePhase('ASCENDING');
        if (!ascensionSoundPlayedRef.current) {
          ascensionSoundPlayedRef.current = true;
          if (settings.soundEnabled) {
            soundEngine.playAscensionSweep(2.6);
          }
        }
        if (elapsed >= 8200 && !secondHissPlayedRef.current) {
          secondHissPlayedRef.current = true;
          if (settings.soundEnabled) {
            soundEngine.playSnakeHiss();
          }
        }

        const t = easeInOutCubic((elapsed - 7200) / (DRAW_DURATION_MS - 7200));
        setBeamX(targetX);
        setBeamOpacity(0.95);
        setMorphProgress(1);
        setSpotlightProgress(t);
        setSnakeSwayDeg(Math.sin((elapsed - 7200) * 0.018) * 7.5);
      } else {
        // Complete at 10.0s!
        if (!completedRef.current) {
          completedRef.current = true;
          setInternalStagePhase('REVEALED');
          setTimeLeftMs(0);
          setBeamX(targetX);
          setMorphProgress(1);
          setSpotlightProgress(1);
          setSnakeSwayDeg(0);
          setBeamOpacity(0.38);

          if (settings.soundEnabled) {
            soundEngine.playWinnerReveal();
          }

          try {
            confetti({
              particleCount: 75,
              spread: 80,
              origin: { y: 0.44, x: Math.min(0.8, Math.max(0.2, targetX / 100)) },
              colors: ['#FBBF24', '#FDE68A', '#10B981', '#FFFBEB'],
              disableForReducedMotion: true,
            });
          } catch {
            // Ignore confetti errors
          }

          onCompleteRef.current();
        }
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activeWinner?.id]);

  // Gentle idle golden beam drift when IDLE
  useEffect(() => {
    if (phase !== 'IDLE') return;
    let frame: number;
    const start = performance.now();
    const idleLoop = (now: number) => {
      const t = (now - start) * 0.0006;
      setBeamX(50 + Math.sin(t) * 16);
      frame = requestAnimationFrame(idleLoop);
    };
    frame = requestAnimationFrame(idleLoop);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  const isDrawing = phase === 'SCANNING';
  const progressPercent = ((DRAW_DURATION_MS - timeLeftMs) / DRAW_DURATION_MS) * 100;
  const secondsDisplay = (timeLeftMs / 1000).toFixed(1);

  const phaseLabel =
    internalStagePhase === 'SCANNING'
      ? 'Đèn sân khấu đang quét tìm người được chọn...'
      : internalStagePhase === 'AWAKENING'
      ? 'Ánh đèn chiếu trúng! Đang biến thành con rắn...'
      : internalStagePhase === 'ASCENDING'
      ? 'Đã biến thành con rắn!'
      : phase === 'REVEALED'
      ? 'Biến hình thành rắn hoàn tất!'
      : eligibleParticipants.length === 0
      ? 'Mọi người đều đã được ánh đèn chọn hóa rắn'
      : 'Mọi người đang đứng trên sân khấu · Sẵn sàng quay (10.0 giây)';

  const canStart = !isDrawing && eligibleParticipants.length > 0;

  return (
    <section
      id="stage-section"
      className="flex flex-col rounded-2xl border border-white/10 bg-[#11192E] overflow-hidden"
    >
      {/* Stage Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10 bg-[#0E1629]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono text-sm font-semibold tabular-nums text-amber-300">
            {secondsDisplay}s
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="text-sm font-medium text-slate-200 truncate">
            {phaseLabel}
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-400 shrink-0">
          <span className="tabular-nums">
            Còn trên sân khấu:{' '}
            <strong className="text-slate-100 font-semibold">
              {eligibleParticipants.length}
            </strong>{' '}
            / {participants.length}
          </span>
          {participants.length > swarmSlots.length && (
            <>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline">
                Hiển thị {swarmSlots.length} người đại diện
              </span>
            </>
          )}
        </div>
      </div>

      {/* 10-second golden progress bar */}
      <div className="h-1 w-full bg-slate-900 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-none"
          style={{
            width: `${isDrawing ? progressPercent : phase === 'REVEALED' ? 100 : 0}%`,
          }}
        />
      </div>

      {/* Main Performance Theater Stage */}
      <div className="relative w-full h-[440px] sm:h-[500px] bg-gradient-to-b from-[#070611] via-[#120F26] to-[#1A1236] select-none overflow-hidden">
        {/* Theater Curtains, Overhead Lighting Truss, Backdrop Glow & Polished Stage Floor */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 1000 500"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="stageBackdropGlow" cx="50%" cy="38%" r="55%">
              <stop offset="0%" stopColor="#6D28D9" stopOpacity="0.42" />
              <stop offset="50%" stopColor="#312E81" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#070611" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="stageSideBeamL" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="stageSideBeamR" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F472B6" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#F472B6" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="stageDeckGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2B1F38" />
              <stop offset="30%" stopColor="#1B1328" />
              <stop offset="100%" stopColor="#090711" />
            </linearGradient>
            <linearGradient id="stageApronGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E162B" />
              <stop offset="100%" stopColor="#05040A" />
            </linearGradient>
            <linearGradient id="curtainRed" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#450A0A" />
              <stop offset="35%" stopColor="#991B1B" />
              <stop offset="68%" stopColor="#7F1D1D" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
            <linearGradient id="curtainRedRight" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#B91C1C" />
              <stop offset="32%" stopColor="#7F1D1D" />
              <stop offset="65%" stopColor="#991B1B" />
              <stop offset="100%" stopColor="#450A0A" />
            </linearGradient>
            <linearGradient id="stageRimGlow" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.15" />
              <stop offset="25%" stopColor="#FDE047" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#FFFBEB" stopOpacity="0.95" />
              <stop offset="75%" stopColor="#FDE047" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.15" />
            </linearGradient>
          </defs>

          {/* Center Theater Atmosphere Glow */}
          <rect width="1000" height="500" fill="url(#stageBackdropGlow)" />

          {/* Glowing Backdrop Show Ring */}
          <circle
            cx="500"
            cy="245"
            r="142"
            fill="none"
            stroke="#FDE047"
            strokeOpacity="0.14"
            strokeWidth="2"
          />
          <circle
            cx="500"
            cy="245"
            r="124"
            fill="none"
            stroke="#A78BFA"
            strokeOpacity="0.18"
            strokeWidth="1.2"
            strokeDasharray="8 8"
          />

          {/* Subtle Diagonal Accent Stage Beams from Corner PAR Lights */}
          <polygon points="118,36 142,36 470,410 310,410" fill="url(#stageSideBeamL)" />
          <polygon points="858,36 882,36 690,410 530,410" fill="url(#stageSideBeamR)" />

          {/* Twinkling Stage Backdrop Bokeh Lights */}
          {STAGE_BOKEH.map((b, idx) => (
            <circle
              key={idx}
              cx={b.x}
              cy={b.y}
              r={b.r}
              fill={b.color}
              className="animate-twinkle"
              style={
                {
                  '--twinkle-dur': b.dur,
                  '--twinkle-delay': b.delay,
                } as React.CSSProperties
              }
            />
          ))}

          {/* Polished Performance Stage Floor */}
          <polygon points="0,350 1000,350 1000,468 0,468" fill="url(#stageDeckGrad)" />

          {/* Perspective Stage Wood Plank Lines */}
          <g stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1">
            <line x1="0" y1="372" x2="1000" y2="372" />
            <line x1="0" y1="400" x2="1000" y2="400" />
            <line x1="0" y1="432" x2="1000" y2="432" />
            {[160, 270, 385, 500, 615, 730, 840].map((px) => (
              <line
                key={px}
                x1={500 + (px - 500) * 0.72}
                y1="350"
                x2={px}
                y2="468"
              />
            ))}
          </g>

          {/* Back Stage Golden Rim Light Bar */}
          <rect x="75" y="347" width="850" height="3.5" rx="1.5" fill="url(#stageRimGlow)" />

          {/* Front Stage Apron & Glowing Rim Strip */}
          <rect x="0" y="466" width="1000" height="34" fill="url(#stageApronGrad)" />
          <rect x="0" y="464" width="1000" height="3.5" fill="url(#stageRimGlow)" />

          {/* Front Stage Footlights */}
          {STAGE_FOOTLIGHTS.map((fx, i) => (
            <g key={i} transform={`translate(${fx}, 474)`}>
              <rect x="-11" y="0" width="22" height="8" rx="2.5" fill="#1E293B" stroke="#475569" strokeWidth="1" />
              <ellipse cx="0" cy="2" rx="6.5" ry="2.2" fill={i % 2 === 0 ? '#FDE047' : '#34D399'} opacity="0.9" />
              <ellipse cx="0" cy="-4" rx="16" ry="5" fill={i % 2 === 0 ? '#FDE047' : '#34D399'} opacity="0.16" />
            </g>
          ))}

          {/* Left & Right Stage Monitor Speakers */}
          <g fill="#0F172A" stroke="#334155" strokeWidth="1.2">
            <polygon points="94,458 134,452 142,468 90,468" />
            <polygon points="866,452 906,458 910,468 858,468" />
          </g>

          {/* Left Velvet Theater Curtain */}
          <g>
            <path d="M 0 0 L 92 0 Q 74 190 88 380 Q 68 425 84 475 L 0 475 Z" fill="url(#curtainRed)" />
            <path d="M 22 0 Q 14 210 24 475" fill="none" stroke="#450A0A" strokeWidth="5" opacity="0.65" />
            <path d="M 48 0 Q 38 200 50 475" fill="none" stroke="#450A0A" strokeWidth="4" opacity="0.6" />
            <path d="M 70 0 Q 56 185 72 475" fill="none" stroke="#FCA5A5" strokeWidth="1.5" opacity="0.22" />
            {/* Gold Tieback */}
            <path d="M 0 280 Q 45 296 80 278" fill="none" stroke="#FBBF24" strokeWidth="4.5" strokeLinecap="round" />
          </g>

          {/* Right Velvet Theater Curtain */}
          <g>
            <path d="M 1000 0 L 908 0 Q 926 190 912 380 Q 932 425 916 475 L 1000 475 Z" fill="url(#curtainRedRight)" />
            <path d="M 978 0 Q 986 210 976 475" fill="none" stroke="#450A0A" strokeWidth="5" opacity="0.65" />
            <path d="M 952 0 Q 962 200 950 475" fill="none" stroke="#450A0A" strokeWidth="4" opacity="0.6" />
            <path d="M 930 0 Q 944 185 928 475" fill="none" stroke="#FCA5A5" strokeWidth="1.5" opacity="0.22" />
            {/* Gold Tieback */}
            <path d="M 1000 280 Q 955 296 920 278" fill="none" stroke="#FBBF24" strokeWidth="4.5" strokeLinecap="round" />
          </g>

          {/* Overhead Steel Lighting Truss Rig */}
          <g>
            <rect x="60" y="18" width="880" height="14" fill="#0F172A" stroke="#334155" strokeWidth="1.2" />
            <line x1="60" y1="21" x2="940" y2="21" stroke="#475569" strokeWidth="1.5" />
            <line x1="60" y1="29" x2="940" y2="29" stroke="#475569" strokeWidth="1.5" />
            {[90, 140, 190, 240, 290, 340, 390, 440, 490, 540, 590, 640, 690, 740, 790, 840, 890].map(
              (tx) => (
                <path
                  key={tx}
                  d={`M ${tx} 21 L ${tx + 25} 29 L ${tx + 50} 21`}
                  fill="none"
                  stroke="#334155"
                  strokeWidth="1.3"
                />
              )
            )}
            {/* Fixed Corner PAR Cans */}
            <g transform="translate(130, 32) rotate(-25)">
              <rect x="-8" y="0" width="16" height="14" rx="2" fill="#1E293B" stroke="#64748B" strokeWidth="1" />
              <ellipse cx="0" cy="14" rx="6" ry="2.2" fill="#38BDF8" />
            </g>
            <g transform="translate(870, 32) rotate(25)">
              <rect x="-8" y="0" width="16" height="14" rx="2" fill="#1E293B" stroke="#64748B" strokeWidth="1" />
              <ellipse cx="0" cy="14" rx="6" ry="2.2" fill="#F472B6" />
            </g>
          </g>

          {/* Top Crimson Scalloped Theater Valance */}
          <path
            d="M 0 0 L 1000 0 L 1000 18 Q 930 28 860 16 Q 790 28 720 16 Q 650 28 580 16 Q 500 28 420 16 Q 350 28 280 16 Q 210 28 140 16 Q 70 28 0 18 Z"
            fill="#7F1D1D"
            stroke="#FBBF24"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
        </svg>

        {/* Moving Stage Spotlight Rig + Volumetric Stage Light Cone */}
        <div
          className="absolute top-[16px] z-20 pointer-events-none will-change-transform"
          style={{
            left: `${beamX}%`,
            transform: 'translate3d(-50%, 0, 0)',
          }}
        >
          {/* Outer Soft Stage Spotlight Cone */}
          <div
            className={`absolute left-1/2 top-[56px] -translate-x-1/2 transition-opacity duration-200 ${
              internalStagePhase === 'ASCENDING' ? 'animate-beam-shimmer' : ''
            }`}
            style={{
              width: internalStagePhase === 'ASCENDING' ? '204px' : '156px',
              height: '412px',
              opacity: beamOpacity,
              clipPath: 'polygon(38% 0%, 62% 0%, 100% 100%, 0% 100%)',
              background:
                internalStagePhase === 'AWAKENING' || internalStagePhase === 'ASCENDING'
                  ? 'linear-gradient(180deg, rgba(255,251,235,0.95) 0%, rgba(253,224,71,0.58) 52%, rgba(251,191,36,0.16) 100%)'
                  : 'linear-gradient(180deg, rgba(255,251,235,0.78) 0%, rgba(253,224,71,0.32) 65%, rgba(251,191,36,0.04) 100%)',
            }}
          />

          {/* Bright Inner Spotlight Core Ray */}
          <div
            className="absolute left-1/2 top-[56px] -translate-x-1/2 pointer-events-none"
            style={{
              width: internalStagePhase === 'ASCENDING' ? '118px' : '86px',
              height: '410px',
              opacity: Math.min(1, beamOpacity + 0.15),
              clipPath: 'polygon(42% 0%, 58% 0%, 92% 100%, 8% 100%)',
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.85) 0%, rgba(254,240,138,0.28) 65%, rgba(253,224,71,0) 100%)',
            }}
          />

          {/* Glowing Spotlight Pool on Stage Floor */}
          <div
            className="absolute left-1/2 top-[436px] -translate-x-1/2 rounded-full blur-md pointer-events-none"
            style={{
              width: internalStagePhase === 'ASCENDING' ? '185px' : '132px',
              height: '28px',
              opacity: Math.min(0.92, beamOpacity + 0.2),
              background:
                'radial-gradient(ellipse at center, rgba(254,249,195,0.9) 0%, rgba(251,191,36,0.45) 55%, transparent 100%)',
            }}
          />

          {/* Overhead Moving-Head Stage Spotlight Fixture */}
          <svg
            width="84"
            height="64"
            viewBox="0 0 84 64"
            className="relative z-10 drop-shadow-[0_0_20px_rgba(253,224,71,0.55)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="spotBody" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#0F172A" />
                <stop offset="45%" stopColor="#334155" />
                <stop offset="100%" stopColor="#0F172A" />
              </linearGradient>
              <radialGradient id="spotLensGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#FEF08A" />
                <stop offset="100%" stopColor="#F59E0B" />
              </radialGradient>
            </defs>
            {/* Truss Clamp */}
            <rect x="31" y="2" width="22" height="7" rx="2" fill="#475569" stroke="#94A3B8" strokeWidth="1" />
            {/* U-Shape Yoke Bracket */}
            <path
              d="M 22 14 L 22 36 Q 22 42 28 42 M 62 14 L 62 36 Q 62 42 56 42"
              fill="none"
              stroke="#64748B"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line x1="22" y1="14" x2="62" y2="14" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
            {/* Spotlight Drum Housing */}
            <rect
              x="25"
              y="18"
              width="34"
              height="34"
              rx="6"
              fill="url(#spotBody)"
              stroke="#64748B"
              strokeWidth="1.2"
            />
            {/* Cooling Fins & Status Ring */}
            <line x1="29" y1="25" x2="55" y2="25" stroke="#1E293B" strokeWidth="2" />
            <line x1="29" y1="30" x2="55" y2="30" stroke="#1E293B" strokeWidth="2" />
            <circle cx="42" cy="36" r="3" fill="#FDE047" opacity="0.9" />
            {/* Flared Lamp Bezel / Barn Doors */}
            <polygon
              points="24,49 60,49 66,57 18,57"
              fill="#1E293B"
              stroke="#94A3B8"
              strokeWidth="1"
            />
            {/* Bright Spotlight Lens */}
            <ellipse cx="42" cy="56" rx="18" ry="4.5" fill="url(#spotLensGlow)" />
          </svg>
        </div>

        {/* Dramatic Stage Spotlight Dimmer when Snake Emerges */}
        <div
          className={`absolute inset-0 z-[18] pointer-events-none bg-slate-950 transition-opacity duration-500 ${
            internalStagePhase === 'AWAKENING' || internalStagePhase === 'ASCENDING'
              ? 'opacity-55'
              : 'opacity-0'
          }`}
        />

        {/* Performers on the Stage (selected person morphs into a snake in the spotlight!) */}
        {swarmSlots.length === 0 ? (
          <div className="absolute inset-x-0 bottom-12 flex flex-col items-center justify-center text-center px-6">
            <p className="text-base font-medium text-slate-900 bg-white/90 px-4 py-2 rounded-xl shadow">
              {participants.length === 0
                ? 'Danh sách đang trống. Hãy nhập số hoặc tên để mọi người xuất hiện trên sân khấu.'
                : 'Mọi người đều đã được ánh đèn chọn hóa rắn. Nhấn "Quay lại từ đầu" để bắt đầu phiên mới.'}
            </p>
          </div>
        ) : (
          <div className="absolute inset-0 z-10 pointer-events-none">
            {swarmSlots.map((slot) => {
              const isTarget = activeWinner?.id === slot.participant.id;
              const isAwakening = isTarget && internalStagePhase === 'AWAKENING';
              const isAscending =
                isTarget &&
                (internalStagePhase === 'ASCENDING' || internalStagePhase === 'REVEALED');
              const isTransforming = isAwakening || isAscending;

              const targetMorph = isTarget ? morphProgress : 0;
              const humanOpacity = isTarget ? Math.max(0, 1 - targetMorph * 2.1) : 1;
              const snakeOpacity = isTarget
                ? Math.min(1, Math.max(0, (targetMorph - 0.25) / 0.35))
                : 0;
              const snakePopScale = isTarget
                ? easeOutBack(Math.min(1, Math.max(0, (targetMorph - 0.22) / 0.78)))
                : 0;
              const showMorphBurst =
                isTarget && targetMorph > 0.08 && targetMorph < 0.96;

              const distanceToBeam = Math.abs(beamX - slot.xPercent);
              const isIlluminated =
                internalStagePhase === 'SCANNING' && distanceToBeam < 7.5;

              const baseBottom = slot.row === 1 ? 38 : 76;
              const liftY = isAscending
                ? -spotlightProgress * 32
                : isAwakening
                ? -8
                : 0;
              const scale = isAscending
                ? 1.28 + spotlightProgress * 0.44
                : isAwakening
                ? 1.26
                : isIlluminated
                ? 1.08
                : 1;
              const tilt = isAscending || isAwakening ? snakeSwayDeg : 0;
              const isDimmedBySpotlight =
                !isTarget &&
                (internalStagePhase === 'AWAKENING' || internalStagePhase === 'ASCENDING');
              const opacity = isDimmedBySpotlight ? 0.35 : 1;

              return (
                <div
                  key={slot.participant.id}
                  className="absolute flex flex-col items-center will-change-transform transition-opacity duration-300"
                  style={{
                    left: `${slot.xPercent}%`,
                    bottom: `${baseBottom}px`,
                    opacity,
                    transform: `translate3d(-50%, ${liftY}px, 0) scale(${scale}) rotate(${tilt}deg)`,
                    zIndex: isTarget ? 30 : slot.row === 1 ? 15 : 10,
                  }}
                >
                  {/* Luminous Ground Pool + Rotating Sunburst + Triple Shockwave Rings */}
                  {isTransforming && (
                    <>
                      <div
                        className="absolute -bottom-2 w-24 h-6 rounded-full bg-amber-300/70 blur-md"
                        aria-hidden="true"
                      />
                      <div
                        className="absolute -inset-8 rounded-full opacity-80 animate-windmill"
                        style={{
                          background:
                            'repeating-conic-gradient(from 0deg, rgba(253,224,71,0.42) 0deg 14deg, transparent 14deg 36deg)',
                          maskImage: 'radial-gradient(circle, black 25%, transparent 72%)',
                          WebkitMaskImage:
                            'radial-gradient(circle, black 25%, transparent 72%)',
                        }}
                        aria-hidden="true"
                      />
                      <div
                        className="absolute -inset-5 rounded-full border-2 border-amber-300/95 animate-ping"
                        style={{ animationDuration: '0.9s' }}
                      />
                      <div
                        className="absolute -inset-7 rounded-full border-2 border-emerald-400/80 animate-ping"
                        style={{ animationDuration: '1.15s', animationDelay: '0.2s' }}
                      />
                    </>
                  )}

                  {/* Rising Floating Sparkles around Emerging Snake */}
                  {isTransforming && snakeOpacity > 0.2 && (
                    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
                      {EMERGENCE_SPARKLES.map((sp, sIdx) => (
                        <span
                          key={sIdx}
                          className="absolute bottom-2 w-2 h-2 rotate-45 animate-sparkle-rise"
                          style={
                            {
                              left: sp.left,
                              backgroundColor: sp.color,
                              boxShadow: `0 0 8px ${sp.color}`,
                              '--sx': sp.sx,
                              '--sdelay': sp.delay,
                            } as React.CSSProperties
                          }
                        />
                      ))}
                    </div>
                  )}

                  {/* Number Tag (extra standout when snake appears) */}
                  <div
                    className={`mb-1 px-1.5 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums leading-none border transition-all ${
                      isTransforming
                        ? 'scale-125 mb-2 bg-gradient-to-r from-amber-300 via-yellow-200 to-emerald-300 text-slate-950 border-white shadow-[0_0_24px_rgba(253,224,71,0.95)]'
                        : isIlluminated
                        ? 'bg-amber-200 text-slate-950 border-amber-100'
                        : 'bg-slate-900/90 text-white border-white/20'
                    }`}
                  >
                    {slot.participant.number}
                  </div>

                  {/* Character Box: Human -> Light Morph -> Standout Snake */}
                  <div className="relative w-[64px] h-[50px] flex items-center justify-center">
                    {/* Intense Golden Light Transformation Flash */}
                    {showMorphBurst && (
                      <div
                        className="absolute -inset-3 rounded-full bg-amber-200/85 blur-md"
                        style={{
                          transform: `scale(${0.7 + Math.sin(targetMorph * Math.PI) * 1.45})`,
                          opacity: Math.sin(targetMorph * Math.PI),
                        }}
                      />
                    )}

                    {/* Human Singer / Stage Artist SVG */}
                    {humanOpacity > 0.02 && (
                      <svg
                        width="58"
                        height="54"
                        viewBox="-6 -10 54 54"
                        style={{
                          opacity: humanOpacity,
                          transform: `scale(${isTarget ? 1 - targetMorph * 0.35 : 1})`,
                        }}
                        className={`absolute inset-0 m-auto overflow-visible ${
                          isIlluminated || isAwakening
                            ? 'drop-shadow-[0_0_12px_rgba(253,224,71,0.8)]'
                            : 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]'
                        }`}
                        aria-hidden="true"
                      >
                        <ellipse cx="20" cy="40" rx="11" ry="2.4" fill="#000000" opacity="0.45" />
                        {/* Glossy Stage Shoes */}
                        <ellipse cx="16.5" cy="39" rx="3.2" ry="1.8" fill="#090D16" />
                        <ellipse cx="23.5" cy="39" rx="3.2" ry="1.8" fill="#090D16" />
                        {/* Tailored Stage Trousers */}
                        <rect x="14.5" y="28" width="4" height="10.5" rx="1.8" fill={slot.pantsColor} />
                        <rect x="21.5" y="28" width="4" height="10.5" rx="1.8" fill={slot.pantsColor} />
                        {/* Left Arm (expressive singer pose) */}
                        <path
                          d={
                            isIlluminated || isAwakening
                              ? 'M 13 20 L 5 11'
                              : 'M 13 20 L 8.5 28'
                          }
                          stroke={slot.shirtColor}
                          strokeWidth="3.8"
                          strokeLinecap="round"
                        />
                        <circle
                          cx={isIlluminated || isAwakening ? 5 : 8.5}
                          cy={isIlluminated || isAwakening ? 11 : 28}
                          r="2.2"
                          fill={slot.skinColor}
                        />
                        {/* Right Arm holding Stage Microphone */}
                        <path
                          d={
                            isIlluminated || isAwakening
                              ? 'M 27 20 L 34 11'
                              : 'M 27 20 L 32 16'
                          }
                          stroke={slot.shirtColor}
                          strokeWidth="3.8"
                          strokeLinecap="round"
                        />
                        <circle
                          cx={isIlluminated || isAwakening ? 34 : 32}
                          cy={isIlluminated || isAwakening ? 11 : 16}
                          r="2.2"
                          fill={slot.skinColor}
                        />
                        {/* Handheld Stage Microphone */}
                        <g
                          transform={
                            isIlluminated || isAwakening
                              ? 'translate(34, 11) rotate(12)'
                              : 'translate(32, 16) rotate(-18)'
                          }
                        >
                          <line x1="0" y1="3" x2="0" y2="-5" stroke="#1E293B" strokeWidth="2.1" strokeLinecap="round" />
                          <circle cx="0" cy="-6.2" r="2.4" fill="#E2E8F0" stroke="#64748B" strokeWidth="0.7" />
                        </g>

                        {/* Sequined Stage Jacket / Tuxedo */}
                        <rect x="12.5" y="17" width="15" height="13" rx="4.2" fill={slot.shirtColor} />
                        {/* White Shirt V-Neck & Satin Lapels */}
                        <polygon points="17.5,17 22.5,17 20,25" fill="#F8FAFC" />
                        <polygon points="15.5,17 17.8,17 19.5,24.5 16.5,22" fill={slot.accentColor} />
                        <polygon points="24.5,17 22.2,17 20.5,24.5 23.5,22" fill={slot.accentColor} />
                        {/* Stage Bowtie */}
                        <polygon points="18,17.2 20,18.2 18,19.2" fill="#F43F5E" />
                        <polygon points="22,17.2 20,18.2 22,19.2" fill="#F43F5E" />
                        <circle cx="20" cy="18.2" r="0.8" fill="#FDE047" />
                        {/* Stage Sequin Sparkles */}
                        <circle cx="14.5" cy="24" r="0.7" fill="#FEF9C3" opacity="0.85" />
                        <circle cx="25.5" cy="25" r="0.7" fill="#FEF9C3" opacity="0.85" />

                        {/* Head */}
                        <circle cx="20" cy="9.5" r="7" fill={slot.skinColor} />
                        {/* Stylish Hair */}
                        <path
                          d="M 13 9 C 13 2, 27 2, 27 9 C 25 6, 15 6, 13 9 Z"
                          fill={slot.hairColor}
                        />
                        {/* Performer Fedora / Stage Hat */}
                        {slot.hasHat && (
                          <g>
                            <ellipse cx="20" cy="4.2" rx="9.5" ry="2.2" fill="#0F172A" stroke={slot.accentColor} strokeWidth="0.6" />
                            <rect x="14.5" y="-2.2" width="11" height="6.4" rx="1.6" fill="#0F172A" />
                            <rect x="14.5" y="2.2" width="11" height="1.5" fill={slot.accentColor} />
                          </g>
                        )}

                        {/* Star Sunglasses or Eyes */}
                        {slot.hasShades ? (
                          <g>
                            <rect x="14.4" y="7.8" width="4.8" height="3.2" rx="1" fill="#0F172A" stroke="#FBBF24" strokeWidth="0.7" />
                            <rect x="20.8" y="7.8" width="4.8" height="3.2" rx="1" fill="#0F172A" stroke="#FBBF24" strokeWidth="0.7" />
                            <line x1="19.2" y1="9" x2="20.8" y2="9" stroke="#FBBF24" strokeWidth="0.8" />
                          </g>
                        ) : (
                          <>
                            <circle cx="17.5" cy="10" r="1.2" fill="#0F172A" />
                            <circle cx="22.5" cy="10" r="1.2" fill="#0F172A" />
                          </>
                        )}

                        {/* Singing Mouth */}
                        {isIlluminated || isAwakening ? (
                          <ellipse cx="20" cy="13.5" rx="2" ry="1.5" fill="#7F1D1D" />
                        ) : (
                          <path
                            d="M 18 13.2 Q 20 14.5 22 13.2"
                            fill="none"
                            stroke="#9A3412"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                          />
                        )}
                      </svg>
                    )}

                    {/* Transformed Singer / Artist Serpent SVG (dressed up, wriggling & flicking forked tongue "xì xì"!) */}
                    {snakeOpacity > 0.02 && (
                      <div
                        className="absolute inset-0 flex items-center justify-center animate-snake-wriggle"
                        style={{ opacity: snakeOpacity }}
                      >
                        <svg
                          width="72"
                          height="58"
                          viewBox="-10 -12 64 58"
                          style={{
                            transform: `scale(${snakePopScale})`,
                          }}
                          className="drop-shadow-[0_0_16px_rgba(253,224,71,0.85)] overflow-visible"
                          aria-hidden="true"
                        >
                          <ellipse cx="22" cy="40" rx="16" ry="2.6" fill="#000000" opacity="0.45" />

                          {/* Stage Mic Stand beside the Singer Snake */}
                          <g>
                            <line x1="5" y1="39" x2="9" y2="15" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
                            <ellipse cx="5" cy="39" rx="4" ry="1.2" fill="#64748B" />
                            <line x1="9" y1="15" x2="14" y2="13" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />
                            <circle cx="14.5" cy="12.5" r="2.3" fill="#E2E8F0" stroke="#FBBF24" strokeWidth="0.8" />
                          </g>

                          {/* Wiggling Tail Tip */}
                          <path
                            d="M 35 35 Q 44 33 43 26 Q 42 22 38 25"
                            fill="none"
                            stroke={slot.bodyColor}
                            strokeWidth="4.5"
                            strokeLinecap="round"
                            className="animate-snake-tail"
                          />

                          {/* Bottom Coil (undulating left-right) */}
                          <g className="animate-snake-coil-a">
                            <rect
                              x="7"
                              y="29"
                              width="30"
                              height="9"
                              rx="4.5"
                              fill={slot.bodyColor}
                              stroke={slot.patternColor}
                              strokeWidth="1"
                            />
                            <line
                              x1="11"
                              y1="34.5"
                              x2="33"
                              y2="34.5"
                              stroke={slot.bellyColor}
                              strokeWidth="2.4"
                              strokeLinecap="round"
                            />
                          </g>

                          {/* Middle S-Coil with Sequined Stage Sash */}
                          <g className="animate-snake-coil-b">
                            <rect
                              x="10"
                              y="22"
                              width="24"
                              height="8.5"
                              rx="4.2"
                              fill={slot.bodyColor}
                              stroke={slot.patternColor}
                              strokeWidth="1"
                            />
                            <circle cx="16" cy="25.5" r="1.5" fill="#FDE047" />
                            <circle cx="22" cy="25.5" r="1.8" fill="#F43F5E" />
                            <circle cx="28" cy="25.5" r="1.5" fill="#FDE047" />
                          </g>

                          {/* Swaying Neck + Singer Bowtie + Top Hat + Star Shades + Flicking Forked Tongue */}
                          <g className="animate-snake-head">
                            <path
                              d="M 22 24 C 22 18, 22 14, 22 11"
                              fill="none"
                              stroke={slot.bodyColor}
                              strokeWidth="8.5"
                              strokeLinecap="round"
                            />
                            {/* Tuxedo Vest Front on Neck */}
                            <path
                              d="M 22 24 C 22 18, 22 15, 22 13"
                              fill="none"
                              stroke="#F8FAFC"
                              strokeWidth="3.4"
                              strokeLinecap="round"
                            />
                            {/* Glittering Performer Bowtie */}
                            <polygon points="18.2,17.2 22,19 18.2,20.8" fill="#F43F5E" stroke="#9F1239" strokeWidth="0.4" />
                            <polygon points="25.8,17.2 22,19 25.8,20.8" fill="#F43F5E" stroke="#9F1239" strokeWidth="0.4" />
                            <circle cx="22" cy="19" r="1.1" fill="#FDE047" />

                            {/* Serpent Head */}
                            <ellipse
                              cx="22"
                              cy="9.5"
                              rx="8.5"
                              ry="6.5"
                              fill={slot.bodyColor}
                              stroke={slot.patternColor}
                              strokeWidth="1"
                            />

                            {/* Darting Forked Tongue */}
                            <path
                              d="M 22 14.5 L 22 22.5 M 22 22.5 L 18.8 25.5 M 22 22.5 L 25.2 25.5"
                              fill="none"
                              stroke="#F43F5E"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="animate-snake-tongue"
                            />

                            {/* Bright Serpent Eyes + Cool Gold-Rimmed Stage Shades */}
                            <circle cx="18.2" cy="8.8" r="2.2" fill="#FEF9C3" />
                            <circle cx="25.8" cy="8.8" r="2.2" fill="#FEF9C3" />
                            <rect x="15.2" y="6.8" width="5.6" height="3.8" rx="1.2" fill="#0F172A" fillOpacity="0.82" stroke="#FDE047" strokeWidth="0.9" />
                            <rect x="23.2" y="6.8" width="5.6" height="3.8" rx="1.2" fill="#0F172A" fillOpacity="0.82" stroke="#FDE047" strokeWidth="0.9" />
                            <line x1="20.8" y1="8.4" x2="23.2" y2="8.4" stroke="#FDE047" strokeWidth="1" />
                            <line x1="16.2" y1="7.8" x2="18.2" y2="9.4" stroke="#FFFFFF" strokeWidth="0.7" strokeOpacity="0.7" />
                            <line x1="24.2" y1="7.8" x2="26.2" y2="9.4" stroke="#FFFFFF" strokeWidth="0.7" strokeOpacity="0.7" />

                            {/* Showman Top Hat with Gold Band */}
                            <g>
                              <ellipse cx="22" cy="3.6" rx="10.2" ry="2.2" fill="#0F172A" stroke="#FBBF24" strokeWidth="0.8" />
                              <rect x="16.2" y="-5.2" width="11.6" height="8.6" rx="1.6" fill="#0F172A" stroke="#334155" strokeWidth="0.6" />
                              <rect x="16.2" y="1" width="11.6" height="2" fill="#FBBF24" />
                            </g>
                          </g>
                        </svg>

                        {/* Floating "xì... xì!" Hiss Wisps */}
                        {isTransforming && snakeOpacity > 0.3 && (
                          <div className="absolute -top-2 -right-5 pointer-events-none" aria-hidden="true">
                            <span
                              className="block font-display font-extrabold text-[11px] italic text-rose-300 drop-shadow-[0_0_6px_rgba(244,63,94,0.85)] animate-hiss-puff"
                              style={{ '--hx': '10px', '--hdelay': '0s' } as React.CSSProperties}
                            >
                              xì...
                            </span>
                            <span
                              className="block font-display font-extrabold text-[10px] italic text-amber-200 drop-shadow-[0_0_6px_rgba(253,224,71,0.85)] animate-hiss-puff"
                              style={{ '--hx': '-14px', '--hdelay': '0.55s' } as React.CSSProperties}
                            >
                              xì xì!
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Short name under character when crowd is compact */}
                  {slot.participant.name && swarmSlots.length <= 16 && (
                    <span className="mt-0.5 max-w-[76px] truncate text-[10px] font-medium text-white bg-slate-900/80 px-1.5 rounded">
                      {slot.participant.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Standout Enlightened Serpent Winner Reveal Card (at 10.0s) */}
        {phase === 'REVEALED' && latestResult && (
          <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#070B16]/65 backdrop-blur-[3px]">
            <div className="relative flex items-center justify-center w-full max-w-md">
              {/* Expanding Golden Shockwaves */}
              <div
                className="absolute w-64 h-64 rounded-full border-2 border-amber-300/75 pointer-events-none animate-shockwave"
                aria-hidden="true"
              />
              <div
                className="absolute w-64 h-64 rounded-full border border-emerald-400/60 pointer-events-none animate-shockwave"
                style={{ animationDelay: '0.18s' }}
                aria-hidden="true"
              />

              <div className="relative w-full rounded-2xl border border-amber-300/50 bg-[#10192E]/95 p-6 sm:p-8 text-center shadow-[0_0_70px_rgba(251,191,36,0.26),0_0_95px_rgba(16,185,129,0.14)]">
                <button
                  type="button"
                  onClick={onDismissReveal}
                  aria-label="Đóng thông báo kết quả"
                  className="absolute top-3.5 right-3.5 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                {/* Animated Wriggling & Tongue-Flicking Singer Snake Emblem */}
                <div className="relative flex justify-center mb-1.5">
                  <div className="relative inline-flex items-center justify-center animate-snake-wriggle">
                    <svg width="82" height="64" viewBox="-10 -12 64 58" className="overflow-visible" aria-hidden="true">
                      <g>
                        <line x1="5" y1="39" x2="9" y2="15" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
                        <ellipse cx="5" cy="39" rx="4" ry="1.2" fill="#64748B" />
                        <line x1="9" y1="15" x2="14" y2="13" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />
                        <circle cx="14.5" cy="12.5" r="2.3" fill="#E2E8F0" stroke="#FBBF24" strokeWidth="0.8" />
                      </g>
                      <path
                        d="M 35 35 Q 44 33 43 26 Q 42 22 38 25"
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        className="animate-snake-tail"
                      />
                      <g className="animate-snake-coil-a">
                        <rect x="7" y="29" width="30" height="9" rx="4.5" fill="#10B981" stroke="#065F46" strokeWidth="1" />
                        <line x1="11" y1="34.5" x2="33" y2="34.5" stroke="#A7F3D0" strokeWidth="2.4" strokeLinecap="round" />
                      </g>
                      <g className="animate-snake-coil-b">
                        <rect x="10" y="22" width="24" height="8.5" rx="4.2" fill="#10B981" stroke="#065F46" strokeWidth="1" />
                        <circle cx="16" cy="25.5" r="1.5" fill="#FDE047" />
                        <circle cx="22" cy="25.5" r="1.8" fill="#F43F5E" />
                        <circle cx="28" cy="25.5" r="1.5" fill="#FDE047" />
                      </g>
                      <g className="animate-snake-head">
                        <path d="M 22 24 L 22 11" fill="none" stroke="#10B981" strokeWidth="8.5" strokeLinecap="round" />
                        <path d="M 22 24 L 22 13" fill="none" stroke="#F8FAFC" strokeWidth="3.4" strokeLinecap="round" />
                        <polygon points="18.2,17.2 22,19 18.2,20.8" fill="#F43F5E" stroke="#9F1239" strokeWidth="0.4" />
                        <polygon points="25.8,17.2 22,19 25.8,20.8" fill="#F43F5E" stroke="#9F1239" strokeWidth="0.4" />
                        <circle cx="22" cy="19" r="1.1" fill="#FDE047" />
                        <ellipse cx="22" cy="9.5" rx="8.5" ry="6.5" fill="#10B981" stroke="#065F46" strokeWidth="1" />
                        <path
                          d="M 22 14.5 L 22 22.5 M 22 22.5 L 18.8 25.5 M 22 22.5 L 25.2 25.5"
                          fill="none"
                          stroke="#F43F5E"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="animate-snake-tongue"
                        />
                        <circle cx="18.2" cy="8.8" r="2.2" fill="#FEF9C3" />
                        <circle cx="25.8" cy="8.8" r="2.2" fill="#FEF9C3" />
                        <rect x="15.2" y="6.8" width="5.6" height="3.8" rx="1.2" fill="#0F172A" fillOpacity="0.82" stroke="#FDE047" strokeWidth="0.9" />
                        <rect x="23.2" y="6.8" width="5.6" height="3.8" rx="1.2" fill="#0F172A" fillOpacity="0.82" stroke="#FDE047" strokeWidth="0.9" />
                        <line x1="20.8" y1="8.4" x2="23.2" y2="8.4" stroke="#FDE047" strokeWidth="1" />
                        <g>
                          <ellipse cx="22" cy="3.6" rx="10.2" ry="2.2" fill="#0F172A" stroke="#FBBF24" strokeWidth="0.8" />
                          <rect x="16.2" y="-5.2" width="11.6" height="8.6" rx="1.6" fill="#0F172A" stroke="#334155" strokeWidth="0.6" />
                          <rect x="16.2" y="1" width="11.6" height="2" fill="#FBBF24" />
                        </g>
                      </g>
                    </svg>
                    <span
                      className="absolute -right-7 top-0 font-display font-extrabold text-xs italic text-rose-300 animate-hiss-puff"
                      style={{ '--hx': '8px', '--hdelay': '0s' } as React.CSSProperties}
                      aria-hidden="true"
                    >
                      xì xì!
                    </span>
                  </div>
                </div>

                <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-300 mb-2">
                  <Sparkles className="w-4 h-4" />
                  <span>Người được chọn đã hóa rắn · Lần #{latestResult.round}</span>
                </div>

                {/* Highlighted Selected Number */}
                <div className="my-2">
                  <div className="inline-block px-6 py-3 rounded-xl bg-gradient-to-b from-amber-300/25 to-emerald-500/15 border border-amber-300/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
                    <span className="font-display font-extrabold text-5xl sm:text-6xl tracking-tight tabular-nums bg-gradient-to-r from-amber-100 via-amber-300 to-yellow-400 bg-clip-text text-transparent drop-shadow-[0_2px_20px_rgba(251,191,36,0.5)]">
                      {latestResult.number}
                    </span>
                  </div>
                </div>

                {latestResult.name && (
                  <h3 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-white text-balance">
                    {latestResult.name}
                  </h3>
                )}

                {latestResult.note && (
                  <p className="mt-1 text-sm text-slate-300">{latestResult.note}</p>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  {eligibleParticipants.length > 0 && (
                    <button
                      type="button"
                      onClick={onStartDraw}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Quay tiếp (10s)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onDismissReveal}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Xác nhận</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Stage Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-t border-white/10 bg-[#0E1629]">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onToggleSetting('allowRepeat')}
            disabled={isDrawing}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
              settings.allowRepeat
                ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            title="Chọn giữ lại hay loại người đã hóa rắn khỏi các lần quay tiếp theo"
          >
            {settings.allowRepeat ? (
              <Repeat className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Ban className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>{settings.allowRepeat ? 'Cho phép quay trùng' : 'Không lặp lại người trúng'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSetting('soundEnabled')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>{settings.soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</span>
          </button>

          {results.length > 0 && (
            <button
              type="button"
              onClick={onResetSession}
              disabled={isDrawing}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Quay lại từ đầu</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onStartDraw}
          disabled={!canStart}
          className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-display font-bold text-base transition-all shadow-[0_0_24px_rgba(251,191,36,0.28)] hover:shadow-[0_0_32px_rgba(251,191,36,0.48)] whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:shadow-none"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{isDrawing ? `Đang quay (${secondsDisplay}s)` : 'Bắt đầu quay (10 giây)'}</span>
        </button>
      </div>
    </section>
  );
};
