'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Volume2, VolumeX, ChevronDown, CircleHelp, Gamepad2, Pause, Play, RotateCcw, Settings2, Trophy, X } from 'lucide-react'

type Point = { x: number; y: number }
type Difficulty = 'easy' | 'normal' | 'hard'
type Status = 'ready' | 'playing' | 'paused' | 'over'
type Game = { snake: Point[]; food: Point; score: number; direction: Point }

const GRID = 20
const CELL = 30
const BOARD = GRID * CELL
const SPEEDS: Record<Difficulty, number> = { easy: 175, normal: 125, hard: 82 }
const LABELS: Record<Difficulty, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' }

function makeGame(): Game {
  return {
    snake: [{ x: 9, y: 10 }, { x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }],
    food: { x: 14, y: 10 },
    score: 0,
    direction: { x: 1, y: 0 },
  }
}

function randomFood(snake: Point[]): Point {
  const open: Point[] = []
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (!snake.some((segment) => segment.x === x && segment.y === y)) open.push({ x, y })
    }
  }
  return open[Math.floor(Math.random() * open.length)] ?? { x: -1, y: -1 }
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, radius)
  ctx.fill()
}

export function SnakeArcade() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<Game>(makeGame())
  const previousSnakeRef = useRef<Point[]>(gameRef.current.snake)
  const queuedDirection = useRef<Point>({ x: 1, y: 0 })
  const lastStepAt = useRef(performance.now())
  const particles = useRef<{ x: number; y: number; born: number; angle: number }[]>([])
  const soundEnabled = useRef(false)
  const [game, setGame] = useState<Game>(gameRef.current)
  const [status, setStatus] = useState<Status>('ready')
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [bestScore, setBestScore] = useState(0)
  const [soundOn, setSoundOn] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [showKeys, setShowKeys] = useState(false)

  const begin = useCallback((resume = false) => {
    if (resume) {
      setStatus('playing')
      return
    }
    const nextGame = makeGame()
    gameRef.current = nextGame
    previousSnakeRef.current = nextGame.snake
    queuedDirection.current = nextGame.direction
    lastStepAt.current = performance.now()
    particles.current = []
    setGame(nextGame)
    setStatus('playing')
  }, [])

  const togglePause = useCallback(() => {
    setStatus((current) => current === 'playing' ? 'paused' : current === 'paused' ? 'playing' : current)
  }, [])

  useEffect(() => {
    soundEnabled.current = soundOn
  }, [soundOn])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      const directions: Record<string, Point> = {
        arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
        arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
        arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
        arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
      }
      const direction = directions[key]
      if (direction) {
        event.preventDefault()
        const current = queuedDirection.current
        const gameDirection = gameRef.current.direction
        const reversesQueued = direction.x === -current.x && direction.y === -current.y
        const reversesCurrent = direction.x === -gameDirection.x && direction.y === -gameDirection.y
        if (!reversesQueued && !reversesCurrent) queuedDirection.current = direction
      } else if (key === ' ' || key === 'spacebar') {
        event.preventDefault()
        togglePause()
      } else if (key === 'r') {
        event.preventDefault()
        begin()
      } else if (key === 'escape') {
        setSettingsOpen(false)
        setShowKeys(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [begin, status, togglePause])

  useEffect(() => {
    if (status !== 'playing') return
    const timer = window.setInterval(() => {
        const current = gameRef.current
        lastStepAt.current = performance.now()
        const direction = queuedDirection.current
      const head = { x: current.snake[0].x + direction.x, y: current.snake[0].y + direction.y }
      const eating = head.x === current.food.x && head.y === current.food.y
      const collisionBody = eating ? current.snake : current.snake.slice(0, -1)
      const hitWall = head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID
      const hitSelf = collisionBody.some((segment) => segment.x === head.x && segment.y === head.y)

      if (hitWall || hitSelf) {
        setStatus('over')
        setBestScore((best) => Math.max(best, current.score))
        return
      }

      const nextSnake = [head, ...current.snake.slice(0, eating ? undefined : -1)]
      const nextGame: Game = {
        snake: nextSnake,
        food: eating ? randomFood(nextSnake) : current.food,
        score: current.score + (eating ? 10 : 0),
        direction,
      }
      previousSnakeRef.current = current.snake
      gameRef.current = nextGame
      setGame(nextGame)

      if (eating) {
        particles.current.push({ x: current.food.x + 0.5, y: current.food.y + 0.5, born: performance.now(), angle: Math.random() * Math.PI * 2 })
        if (soundEnabled.current) {
          const AudioContextClass = window.AudioContext
          if (AudioContextClass) {
            const audio = new AudioContextClass()
            const oscillator = audio.createOscillator()
            const gain = audio.createGain()
            oscillator.type = 'sine'
            oscillator.frequency.setValueAtTime(540, audio.currentTime)
            oscillator.frequency.exponentialRampToValueAtTime(880, audio.currentTime + 0.08)
            gain.gain.setValueAtTime(0.055, audio.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.13)
            oscillator.connect(gain)
            gain.connect(audio.destination)
            oscillator.start()
            oscillator.stop(audio.currentTime + 0.13)
            oscillator.onended = () => void audio.close()
          }
        }
      }
    }, SPEEDS[difficulty])
    return () => window.clearInterval(timer)
  }, [difficulty, status])

  useEffect(() => {
    let frame = 0
    const draw = (now: number) => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const ratio = window.devicePixelRatio || 1
      if (canvas.width !== BOARD * ratio || canvas.height !== BOARD * ratio) {
        canvas.width = BOARD * ratio
        canvas.height = BOARD * ratio
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, BOARD, BOARD)
      ctx.fillStyle = '#080d12'
      ctx.fillRect(0, 0, BOARD, BOARD)

      ctx.strokeStyle = 'rgba(210, 231, 220, 0.055)'
      ctx.lineWidth = 1
      for (let i = 0; i <= GRID; i += 1) {
        const line = i * CELL + 0.5
        ctx.beginPath()
        ctx.moveTo(line, 0)
        ctx.lineTo(line, BOARD)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(0, line)
        ctx.lineTo(BOARD, line)
        ctx.stroke()
      }

      const current = gameRef.current
      const previous = previousSnakeRef.current
      const movementBlend = status === 'playing' ? Math.min(1, (now - lastStepAt.current) / SPEEDS[difficulty]) : 1
      const interpolated = current.snake.map((segment, index) => {
        const old = previous[index] ?? previous[previous.length - 1] ?? segment
        return { x: old.x + (segment.x - old.x) * movementBlend, y: old.y + (segment.y - old.y) * movementBlend }
      })

      const pulse = 0.86 + Math.sin(now / 180) * 0.12
      const foodX = (current.food.x + 0.5) * CELL
      const foodY = (current.food.y + 0.5) * CELL
      ctx.save()
      ctx.shadowColor = '#9b6bff'
      ctx.shadowBlur = 21 * pulse
      ctx.fillStyle = '#9b6bff'
      ctx.beginPath()
      ctx.arc(foodX, foodY, 7.2 * pulse, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.fillStyle = '#f4f3ff'
      ctx.globalAlpha = 0.9
      ctx.beginPath()
      ctx.arc(foodX - 2, foodY - 2, 1.8, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      ctx.save()
      interpolated.forEach((segment, index) => {
        const inset = index === 0 ? 3.1 : 4.2
        const px = segment.x * CELL + inset
        const py = segment.y * CELL + inset
        const side = CELL - inset * 2
        ctx.shadowColor = '#39ff88'
        ctx.shadowBlur = index === 0 ? 20 : 10
        ctx.fillStyle = index === 0 ? '#68ff9d' : `rgba(57, 255, 136, ${Math.max(0.43, 0.93 - index * 0.025)})`
        roundedRect(ctx, px, py, side, side, index === 0 ? 9 : 7)
      })
      ctx.shadowBlur = 0
      const head = interpolated[0]
      if (head) {
        const direction = current.direction
        const eyeBaseX = head.x * CELL + CELL / 2 + direction.x * 4
        const eyeBaseY = head.y * CELL + CELL / 2 + direction.y * 4
        const perpX = -direction.y * 4.2
        const perpY = direction.x * 4.2
        ctx.fillStyle = '#09120d'
        for (const side of [-1, 1]) {
          ctx.beginPath()
          ctx.arc(eyeBaseX + perpX * side, eyeBaseY + perpY * side, 1.65, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.restore()

      particles.current = particles.current.filter((particle) => now - particle.born < 460)
      particles.current.forEach((particle) => {
        const age = (now - particle.born) / 460
        for (let i = 0; i < 6; i += 1) {
          const angle = particle.angle + (Math.PI * 2 * i) / 6
          const distance = age * (9 + (i % 3) * 2)
          ctx.globalAlpha = 1 - age
          ctx.fillStyle = '#b9ffd2'
          ctx.beginPath()
          ctx.arc(particle.x * CELL + Math.cos(angle) * distance, particle.y * CELL + Math.sin(angle) * distance, 1.7 * (1 - age * 0.5), 0, Math.PI * 2)
          ctx.fill()
        }
      })
      ctx.globalAlpha = 1
      frame = window.requestAnimationFrame(draw)
    }
    frame = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(frame)
  }, [difficulty, status])

  const setDirection = (direction: Point) => {
    const current = queuedDirection.current
    if (direction.x !== -current.x || direction.y !== -current.y) queuedDirection.current = direction
  }

  const statusLabel = status === 'playing' ? 'IN THE GROOVE' : status === 'paused' ? 'PAUSED' : status === 'over' ? 'RUN ENDED' : 'READY WHEN YOU ARE'

  return (
    <main className="arcade-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Neon Serpent home">
          <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
          <span className="brand-name">SERPENT<span> / ARCADE</span></span>
        </a>
        <div className="topbar-actions">
          <span className="edition-label"><span className="live-dot" /> CLASSIC MODE</span>
          <div className="settings-wrap">
            <button className={`icon-button ${settingsOpen ? 'is-active' : ''}`} aria-label="Game settings" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((open) => !open)}>
              <Settings2 size={18} strokeWidth={1.8} />
            </button>
            {settingsOpen && (
              <div className="settings-popover" role="dialog" aria-label="Game settings">
                <div className="popover-head"><span>GAME SETTINGS</span><button className="tiny-icon" aria-label="Close settings" onClick={() => setSettingsOpen(false)}><X size={15} /></button></div>
                <div className="setting-row"><div><strong>Difficulty</strong><small>Set your pace</small></div><div className="difficulty-picker" role="group" aria-label="Difficulty">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((level) => <button key={level} className={difficulty === level ? 'selected' : ''} onClick={() => setDifficulty(level)}>{LABELS[level]}</button>)}
                </div></div>
                <button className="setting-toggle" onClick={() => setSoundOn((on) => !on)}><span><strong>Sound effects</strong><small>Food pickup chime</small></span><span className={`toggle-track ${soundOn ? 'on' : ''}`}><span /></span></button>
                <button className="setting-toggle" onClick={() => setShowKeys((show) => !show)}><span><strong>Keyboard guide</strong><small>Show control hints</small></span><span className={`toggle-track ${showKeys ? 'on' : ''}`}><span /></span></button>
              </div>
            )}
          </div>
          <button className="icon-button sound-button" aria-label={soundOn ? 'Mute sound effects' : 'Enable sound effects'} onClick={() => setSoundOn((on) => !on)}>
            {soundOn ? <Volume2 size={18} strokeWidth={1.8} /> : <VolumeX size={18} strokeWidth={1.8} />}
          </button>
        </div>
      </header>

      <section className="intro-row" id="home">
        <div>
          <p className="eyebrow"><span className="eyebrow-line" /> THE ORIGINAL, REIMAGINED</p>
          <h1>One more <span>bite.</span></h1>
          <p className="intro-copy">A little focus. A little nerve. See how long you can last.</p>
        </div>
        <div className="best-score-chip"><span className="trophy-icon"><Trophy size={17} /></span><span><small>PERSONAL BEST</small><strong>{String(Math.max(bestScore, game.score)).padStart(3, '0')}</strong></span></div>
      </section>

      <section className="game-layout" aria-label="Snake arcade game">
        <div className="game-column">
          <div className="score-strip">
            <div className="score-main"><span className="score-label">SCORE</span><strong>{String(game.score).padStart(3, '0')}</strong><span className="score-unit">PTS</span></div>
            <div className="score-divider" />
            <div className="score-stat"><span>BEST</span><strong>{String(Math.max(bestScore, game.score)).padStart(3, '0')}</strong></div>
            <div className="score-stat"><span>LENGTH</span><strong>{String(game.snake.length).padStart(2, '0')}<small> SEG</small></strong></div>
            <div className="speed-readout"><span className="speed-bars"><i /><i /><i /><i /><i /></span><span>{LABELS[difficulty].toUpperCase()}<small> PACE</small></span></div>
          </div>

          <div className={`board-frame ${status === 'over' ? 'board-ended' : ''}`}>
            <div className="board-topline"><span className="board-coordinate">ARENA <b>01</b></span><span className="board-status"><span className={`status-indicator ${status}`} />{statusLabel}</span><span className="board-coordinate">20 × 20</span></div>
            <div className="canvas-wrap">
              <canvas ref={canvasRef} className="game-canvas" width={BOARD} height={BOARD} aria-label={`Snake game board. Score ${game.score}. ${statusLabel}.`} role="img" />
              {status === 'ready' && <div className="game-overlay intro-overlay"><div className="overlay-content"><div className="snake-glyph" aria-hidden="true"><span /><span /><span /><span /><span /></div><p className="overlay-kicker">READY PLAYER ONE</p><h2>Eat. Grow.<br /><em>Survive.</em></h2><p className="overlay-description">One bite at a time. Don&apos;t hit the wall.</p><button className="play-button" onClick={() => begin()}><Play size={16} fill="currentColor" /> PLAY ARCADE <span>↗</span></button><div className="overlay-hint"><kbd>SPACE</kbd> TO PAUSE <b>·</b> <kbd>R</kbd> TO RESTART</div></div></div>}
              {status === 'paused' && <div className="game-overlay pause-overlay"><div className="pause-card"><span className="pause-icon"><Pause size={20} fill="currentColor" /></span><p className="overlay-kicker">TAKE YOUR TIME</p><h2>Paused<span>.</span></h2><button className="play-button" onClick={() => begin(true)}><Play size={15} fill="currentColor" /> KEEP GOING</button><button className="text-button" onClick={() => begin()}>Start a fresh run</button></div></div>}
              {status === 'over' && <div className="game-overlay over-overlay"><div className="pause-card"><span className="over-mark">×</span><p className="overlay-kicker">THAT WAS A GOOD RUN</p><h2>Game over<span>.</span></h2><div className="final-score"><span>FINAL SCORE</span><strong>{String(game.score).padStart(3, '0')}</strong></div><p className="final-best">PERSONAL BEST <b>{String(Math.max(bestScore, game.score)).padStart(3, '0')}</b> <span>·</span> LENGTH <b>{game.snake.length}</b></p><button className="play-button" onClick={() => begin()}><RotateCcw size={15} /> RUN IT BACK</button><button className="text-button" onClick={() => { const fresh = makeGame(); gameRef.current = fresh; previousSnakeRef.current = fresh.snake; queuedDirection.current = fresh.direction; setGame(fresh); setStatus('ready') }}>Back to main menu</button></div></div>}
            </div>
            <div className="board-bottomline"><span><span className="bottom-dot" /> YOUR RUN, YOUR RULES</span><span>ARROWS <b>OR</b> WASD</span></div>
          </div>

          <div className="under-board-actions">
            <button className="control-button primary-control" onClick={() => status === 'paused' ? begin(true) : status === 'playing' ? togglePause() : begin()}>
              {status === 'playing' ? <><Pause size={16} /> PAUSE</> : status === 'paused' ? <><Play size={16} fill="currentColor" /> RESUME</> : <><Play size={16} fill="currentColor" /> {status === 'over' ? 'PLAY AGAIN' : 'START GAME'}</>}
            </button>
            <button className="control-button" onClick={() => begin()}><RotateCcw size={15} /> RESTART <kbd>R</kbd></button>
            <button className={`control-button help-control ${showKeys ? 'control-active' : ''}`} onClick={() => setShowKeys((show) => !show)}><CircleHelp size={16} /> HOW TO PLAY</button>
          </div>
          <div className="mobile-dpad" role="group" aria-label="On-screen directional controls">
            <button type="button" aria-label="Move up" onClick={() => setDirection({ x: 0, y: -1 })}><ArrowUp size={20} /></button>
            <div>
              <button type="button" aria-label="Move left" onClick={() => setDirection({ x: -1, y: 0 })}><ArrowLeft size={20} /></button>
              <button type="button" aria-label="Move down" onClick={() => setDirection({ x: 0, y: 1 })}><ArrowDown size={20} /></button>
              <button type="button" aria-label="Move right" onClick={() => setDirection({ x: 1, y: 0 })}><ArrowRight size={20} /></button>
            </div>
          </div>
          {showKeys && <div className="keys-guide"><div className="keys-copy"><strong>Find your rhythm.</strong><span>Collect every orb. The longer you grow, the tighter it gets.</span></div><div className="key-cluster"><kbd className="key-up"><ArrowUp size={13} /></kbd><div><kbd><ArrowLeft size={13} /></kbd><kbd><ArrowDown size={13} /></kbd><kbd><ArrowRight size={13} /></kbd></div></div><span className="key-caption">OR USE WASD</span></div>}
        </div>

        <aside className="side-rail">
          <div className="rail-section session-card">
            <div className="rail-heading"><span>YOUR SESSION</span><Gamepad2 size={16} /></div>
            <div className="session-state"><span className={`status-indicator ${status}`} /><strong>{status === 'playing' ? 'In motion' : status === 'paused' ? 'On pause' : status === 'over' ? 'Run complete' : 'Ready to play'}</strong></div>
            <p>{status === 'playing' ? 'Keep your eyes on the next turn.' : status === 'over' ? 'Every run starts with one move.' : 'The board is yours. Take the first move.'}</p>
            <div className="rail-rule" />
            <span className="rail-label">DIFFICULTY</span>
            <div className="rail-difficulty">{(['easy', 'normal', 'hard'] as Difficulty[]).map((level) => <button key={level} className={difficulty === level ? 'selected' : ''} onClick={() => setDifficulty(level)} aria-pressed={difficulty === level}>{LABELS[level]}</button>)}</div>
            <div className="speed-scale"><span>SLOW</span><div className="speed-bars"><i className={difficulty === 'easy' ? 'lit' : ''} /><i className={difficulty !== 'easy' ? 'lit' : ''} /><i className={difficulty === 'hard' ? 'lit' : ''} /><i /><i /></div><span>FAST</span></div>
          </div>
          <div className="rail-section controls-card">
            <div className="rail-heading"><span>CONTROLS</span><span className="controls-caption">KEYBOARD</span></div>
            <div className="control-row"><div className="arrow-keys"><kbd><ArrowUp size={11} /></kbd><div><kbd><ArrowLeft size={11} /></kbd><kbd><ArrowDown size={11} /></kbd><kbd><ArrowRight size={11} /></kbd></div></div><span>Move snake</span></div>
            <div className="control-row"><kbd className="wide-key">SPACE</kbd><span>Pause / resume</span></div>
            <div className="control-row"><kbd>R</kbd><span>New run</span></div>
            <div className="rail-footnote">OR USE <b>W A S D</b> TO MOVE</div>
          </div>
          <div className="rail-quote"><span className="quote-mark">“</span><p>There&apos;s always room for one more.</p><span className="quote-credit">— THE SERPENT</span></div>
        </aside>
      </section>

      <footer className="page-footer"><span>© 2026 SERPENT ARCADE</span><span>BUILT FOR THE LOVE OF THE GAME <b>✳</b></span><button onClick={() => setShowKeys((show) => !show)}>GAME GUIDE <ChevronDown size={13} /></button></footer>

    </main>
  )
}
