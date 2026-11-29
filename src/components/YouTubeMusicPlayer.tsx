import { useEffect, useRef, useState } from 'react';
import { Loader2, Music2, Play } from 'lucide-react';
import { EVENT_INFO } from '../utils/partyLogic';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  setPlaybackQuality?: (suggestedQuality: string) => void;
  getPlayerState: () => number;
  getCurrentTime?: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YT_ENDED = 0;
const YT_PLAYING = 1;
const YT_PAUSED = 2;
const YT_BUFFERING = 3;

const IFRAME_ID = 'cali-yt-audio-player';
const AUDIO_START_SEC = 10;

type GateStatus = 'loading' | 'ready' | 'starting' | 'entered';

function getOrCreatePreloadedIframe(): HTMLIFrameElement {
  const existing = document.getElementById(IFRAME_ID) as HTMLIFrameElement | null;
  if (existing) return existing;

  const iframe = document.createElement('iframe');
  iframe.id = IFRAME_ID;
  iframe.title = 'Música de fondo de la invitación';
  iframe.width = '200';
  iframe.height = '200';
  iframe.allow = 'autoplay; encrypted-media';
  iframe.tabIndex = -1;
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText =
    'position:fixed;bottom:0;left:0;width:200px;height:200px;border:0;opacity:0.01;pointer-events:none;z-index:55;';

  const params = new URLSearchParams({
    enablejsapi: '1',
    autoplay: '1',
    mute: '1',
    playsinline: '1',
    controls: '0',
    disablekb: '1',
    fs: '0',
    iv_load_policy: '3',
    rel: '0',
    vq: 'tiny',
    start: String(AUDIO_START_SEC),
    origin: window.location.origin,
  });
  iframe.src = `https://www.youtube.com/embed/${EVENT_INFO.youtubeVideoId}?${params.toString()}`;
  document.body.prepend(iframe);
  return iframe;
}

export function YouTubeMusicPlayer() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const prebufferedRef = useRef(false);
  const statusRef = useRef<GateStatus>('loading');

  // Reloj real de audio para comprobar que la canción avanzó de verdad (no solo buffering)
  const latestStateRef = useRef<number>(-1);
  const latestMutedRef = useRef<boolean>(true);
  const latestTimeRef = useRef<number>(0);
  const unmutedStartTimeRef = useRef<number | null>(null);
  const startVerifyIntervalRef = useRef<number | null>(null);
  const startSafetyTimeoutRef = useRef<number | null>(null);

  const [status, setStatus] = useState<GateStatus>('loading');

  const setGateStatus = (next: GateStatus) => {
    statusRef.current = next;
    setStatus(next);
  };

  const clearStartTimers = () => {
    if (startVerifyIntervalRef.current !== null) {
      window.clearInterval(startVerifyIntervalRef.current);
      startVerifyIntervalRef.current = null;
    }
    if (startSafetyTimeoutRef.current !== null) {
      window.clearTimeout(startSafetyTimeoutRef.current);
      startSafetyTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    let disposed = false;
    let apiPollTimer: number | null = null;
    let preloadMonitorTimer: number | null = null;
    let readyFallbackTimer: number | null = null;
    let handshakeTimer: number | null = null;

    const iframe = getOrCreatePreloadedIframe();
    iframeRef.current = iframe;

    const sendRaw = (payload: Record<string, unknown>) => {
      try {
        iframe.contentWindow?.postMessage(JSON.stringify(payload), '*');
      } catch {
        // Ignore cross-origin postMessage readiness errors
      }
    };

    const sendCmd = (func: string, args: unknown[] = []) => {
      sendRaw({ event: 'command', func, args });
    };

    const finishEnteringWithSound = () => {
      if (disposed) return;
      clearStartTimers();
      if (statusRef.current !== 'entered') {
        setGateStatus('entered');
      }
    };

    const markPrebufferedReady = () => {
      if (disposed || prebufferedRef.current) return;
      prebufferedRef.current = true;
      if (readyFallbackTimer !== null) {
        window.clearTimeout(readyFallbackTimer);
        readyFallbackTimer = null;
      }
      if (statusRef.current === 'loading') {
        setGateStatus('ready');
      }
    };

    // Comprobar con el reloj real (currentTime) si la canción ya descargó audio real en memoria
    const pollPreloadHealth = () => {
      if (disposed || statusRef.current === 'entered') return;
      const p = playerRef.current;
      let st = latestStateRef.current;
      let muted = latestMutedRef.current;
      let curT = latestTimeRef.current;

      if (p && playerReadyRef.current) {
        try {
          st = p.getPlayerState();
          muted = p.isMuted();
          curT = p.getCurrentTime?.() ?? curT;
          latestStateRef.current = st;
          latestMutedRef.current = muted;
          latestTimeRef.current = curT;
        } catch {
          // Use latest infoDelivery values
        }
      }

      // Si por alguna razón arrancó antes del segundo 4 (silencio inicial), saltar al segundo 4 de inmediato
      if (st === YT_PLAYING && curT < AUDIO_START_SEC - 0.25) {
        try {
          if (p && playerReadyRef.current) {
            p.seekTo(AUDIO_START_SEC, true);
          } else {
            sendCmd('seekTo', [AUDIO_START_SEC, true]);
          }
          latestTimeRef.current = AUDIO_START_SEC;
        } catch {
          // Ignore skip-silence seek error
        }
        return;
      }

      // Durante 'loading': mantener el audio corriendo en silencio desde el segundo 4 (NO pausar!) para sonar en 0ms.
      // Solo marcamos 'ready' cuando currentTime >= 4.45s (audio real descargado y decodificado en RAM).
      if (statusRef.current === 'loading' && st === YT_PLAYING && curT >= AUDIO_START_SEC + 0.45) {
        markPrebufferedReady();
      }

      // Mientras el usuario aún no pulsa "Abrir con música", mantener la precarga caliente cerca del segundo 4
      // (si avanza más de 6s en silencio, rebobinar al segundo 4 en RAM sin pausar)
      if (
        (statusRef.current === 'loading' || statusRef.current === 'ready') &&
        st === YT_PLAYING &&
        muted &&
        curT > AUDIO_START_SEC + 6
      ) {
        try {
          if (p && playerReadyRef.current) {
            p.seekTo(AUDIO_START_SEC, false);
          } else {
            sendCmd('seekTo', [AUDIO_START_SEC, false]);
          }
          latestTimeRef.current = AUDIO_START_SEC;
        } catch {
          // Ignore loop-in-ram seek error
        }
      }
    };

    // Escuchar mensajes directos de YouTube (infoDelivery / onReady)
    const handleMessage = (event: MessageEvent) => {
      if (disposed || typeof event.data !== 'string') return;
      if (
        !event.origin.includes('youtube.com') &&
        !event.origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      let msg: {
        event?: string;
        info?: { playerState?: number; muted?: boolean; currentTime?: number };
      };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.event === 'onReady') {
        if (handshakeTimer !== null) {
          window.clearInterval(handshakeTimer);
          handshakeTimer = null;
        }
        if (statusRef.current === 'starting') {
          sendCmd('unMute');
          sendCmd('setVolume', [95]);
          sendCmd('playVideo');
        }
      }

      if (msg.event === 'infoDelivery' && msg.info) {
        if (typeof msg.info.playerState === 'number') {
          latestStateRef.current = msg.info.playerState;
        }
        if (typeof msg.info.muted === 'boolean') {
          latestMutedRef.current = msg.info.muted;
        }
        if (typeof msg.info.currentTime === 'number') {
          latestTimeRef.current = msg.info.currentTime;
        }

        const st = latestStateRef.current;
        const muted = latestMutedRef.current;
        const curT = latestTimeRef.current;

        if (st === YT_PLAYING) {
          if (statusRef.current === 'loading' && curT >= AUDIO_START_SEC + 0.45) {
            markPrebufferedReady();
          } else if (statusRef.current === 'starting' && !muted && curT >= AUDIO_START_SEC - 0.15) {
            if (unmutedStartTimeRef.current === null) {
              unmutedStartTimeRef.current = curT;
            } else if (curT >= unmutedStartTimeRef.current + 0.28) {
              finishEnteringWithSound();
            }
          }
        } else if (st === YT_ENDED && statusRef.current === 'entered') {
          sendCmd('seekTo', [AUDIO_START_SEC, true]);
          sendCmd('playVideo');
        }
      }
    };

    const attachPlayer = () => {
      if (disposed || playerRef.current || !window.YT?.Player) return;

      const player = new window.YT.Player(iframe, {
        events: {
          onReady: (event) => {
            if (disposed) return;
            playerRef.current = event.target;
            playerReadyRef.current = true;

            try {
              const st = event.target.getPlayerState();
              latestStateRef.current = st;
              event.target.setVolume(95);

              if (statusRef.current === 'starting') {
                event.target.unMute();
                event.target.playVideo();
                return;
              }

              if (statusRef.current === 'loading') {
                if (st !== YT_PLAYING && st !== YT_BUFFERING) {
                  event.target.setPlaybackQuality?.('tiny');
                  event.target.mute();
                  event.target.playVideo();
                }
                // Si el teléfono está en Modo Ahorro y bloquea incluso autoplay silencioso,
                // habilitar el botón tras 2.4s para arrancar al primer toque directo
                if (readyFallbackTimer !== null) window.clearTimeout(readyFallbackTimer);
                readyFallbackTimer = window.setTimeout(() => {
                  if (!disposed && statusRef.current === 'loading') {
                    setGateStatus('ready');
                  }
                }, 2400);
              }
            } catch {
              if (statusRef.current === 'loading') setGateStatus('ready');
            }
          },
          onStateChange: (event) => {
            if (disposed) return;
            latestStateRef.current = event.data;

            if (event.data === YT_ENDED) {
              if (statusRef.current === 'entered') {
                try {
                  event.target.seekTo(AUDIO_START_SEC, true);
                  event.target.playVideo();
                } catch {
                  // Ignore loop error
                }
              }
              return;
            }

            if (event.data === YT_PLAYING) {
              try {
                const muted = event.target.isMuted();
                const curT = event.target.getCurrentTime?.() ?? latestTimeRef.current;
                latestMutedRef.current = muted;
                latestTimeRef.current = curT;

                if (curT < AUDIO_START_SEC - 0.25) {
                  event.target.seekTo(AUDIO_START_SEC, true);
                  return;
                }

                if (statusRef.current === 'loading' && curT >= AUDIO_START_SEC + 0.45) {
                  markPrebufferedReady();
                  return;
                }

                if (statusRef.current === 'starting') {
                  if (muted) {
                    event.target.unMute();
                    event.target.setVolume(95);
                  } else if (unmutedStartTimeRef.current === null) {
                    unmutedStartTimeRef.current = curT;
                  }
                }
              } catch {
                // Ignore transient state read error
              }
            }
          },
          onError: () => {
            if (!disposed && statusRef.current === 'loading') {
              setGateStatus('ready');
            }
          },
        },
      });

      playerRef.current = player;
    };

    window.addEventListener('message', handleMessage);

    // Monitorear cada 140ms el buffer real de audio mientras estamos en la portada
    preloadMonitorTimer = window.setInterval(pollPreloadHealth, 140);

    // Handshake inmediato por si el iframe de index.html ya terminó de cargar antes de montar React
    sendRaw({ event: 'listening', id: 1, channel: 'widget' });
    handshakeTimer = window.setInterval(() => {
      if (disposed || playerReadyRef.current || prebufferedRef.current) {
        if (handshakeTimer !== null) {
          window.clearInterval(handshakeTimer);
          handshakeTimer = null;
        }
        return;
      }
      sendRaw({ event: 'listening', id: 1, channel: 'widget' });
    }, 260);

    // Seguridad máxima si el script de YouTube tarda mucho en responder (el usuario siempre tiene "Entrar sin música")
    readyFallbackTimer = window.setTimeout(() => {
      if (!disposed && statusRef.current === 'loading') {
        setGateStatus('ready');
      }
    }, 5500);

    if (window.YT?.Player) {
      attachPlayer();
    } else {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        attachPlayer();
      };

      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existingScript) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        document.head.appendChild(script);
      }

      apiPollTimer = window.setInterval(() => {
        if (disposed || playerRef.current) {
          if (apiPollTimer !== null) window.clearInterval(apiPollTimer);
          return;
        }
        if (window.YT?.Player) {
          if (apiPollTimer !== null) window.clearInterval(apiPollTimer);
          attachPlayer();
        }
      }, 120);
    }

    return () => {
      disposed = true;
      window.removeEventListener('message', handleMessage);
      if (apiPollTimer !== null) window.clearInterval(apiPollTimer);
      if (preloadMonitorTimer !== null) window.clearInterval(preloadMonitorTimer);
      if (readyFallbackTimer !== null) window.clearTimeout(readyFallbackTimer);
      if (handshakeTimer !== null) window.clearInterval(handshakeTimer);
      clearStartTimers();
    };
  }, []);

  // Clic real del usuario en "Abrir con música":
  // desbloquea el audio YA corriendo y NO abre la invitación hasta comprobar que el reloj de sonido avanzó de verdad (suena desde ANTES de la Escena 1 "Q'hubo Ve!")
  const handleEnterWithMusic = () => {
    unmutedStartTimeRef.current = null;
    setGateStatus('starting');

    const player = playerRef.current;
    const win = iframeRef.current?.contentWindow;

    let wasAlreadyPlayingHot = false;
    let awaitingSeekToStart = false;
    try {
      if (player && playerReadyRef.current) {
        const st = player.getPlayerState();
        const curT = player.getCurrentTime?.() ?? latestTimeRef.current;
        player.unMute();
        player.setVolume(95);
        // Saltar el silencio inicial (< 3.8s) o rebobinar al segundo 4 si avanzó más de 5s en silencio
        if (curT < AUDIO_START_SEC - 0.2) {
          awaitingSeekToStart = true;
          player.seekTo(AUDIO_START_SEC, true);
        } else if (curT > AUDIO_START_SEC + 5) {
          awaitingSeekToStart = true;
          player.seekTo(AUDIO_START_SEC, false);
        }
        if (st === YT_PLAYING) {
          wasAlreadyPlayingHot = true;
          unmutedStartTimeRef.current = awaitingSeekToStart ? null : curT;
        } else {
          player.playVideo();
        }
      }
    } catch {
      // Fall back to direct postMessage below
    }

    try {
      if (win) {
        win.postMessage(JSON.stringify({ event: 'command', func: 'unMute', args: [] }), '*');
        win.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [95] }), '*');
        if (!wasAlreadyPlayingHot) {
          win.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
        }
      }
    } catch {
      // Ignore postMessage error
    }

    clearStartTimers();

    // Verificar cada 100ms que la canción esté sonando desde >= segundo 4 SIN mute y avanzando frames reales de audio (>= 0.28s)
    startVerifyIntervalRef.current = window.setInterval(() => {
      if (statusRef.current !== 'starting') {
        clearStartTimers();
        return;
      }

      const p = playerRef.current;
      let st = latestStateRef.current;
      let muted = latestMutedRef.current;
      let curT = latestTimeRef.current;

      if (p && playerReadyRef.current) {
        try {
          st = p.getPlayerState();
          muted = p.isMuted();
          curT = p.getCurrentTime?.() ?? curT;
          latestStateRef.current = st;
          latestMutedRef.current = muted;
          latestTimeRef.current = curT;

          if (muted) {
            p.unMute();
            p.setVolume(95);
          }
          if (st !== YT_PLAYING && st !== YT_BUFFERING) {
            p.playVideo();
          }
        } catch {
          // Use latest known state
        }
      }

      if (st === YT_PLAYING && !muted) {
        if (curT < AUDIO_START_SEC - 0.2) {
          try {
            if (p && playerReadyRef.current) {
              p.seekTo(AUDIO_START_SEC, true);
            } else {
              win?.postMessage(
                JSON.stringify({ event: 'command', func: 'seekTo', args: [AUDIO_START_SEC, true] }),
                '*'
              );
            }
          } catch {
            // Ignore seek retry
          }
          return;
        }
        if (awaitingSeekToStart && curT > AUDIO_START_SEC + 2) {
          return;
        }
        awaitingSeekToStart = false;
        if (unmutedStartTimeRef.current === null) {
          unmutedStartTimeRef.current = curT;
        } else if (curT >= unmutedStartTimeRef.current + 0.28) {
          // El audio real (ya sin silencio inicial) está avanzando: abrir la invitación de inmediato
          clearStartTimers();
          setGateStatus('entered');
        }
      }
    }, 100);

    // Límite de seguridad amplio (9s) por si YouTube está bloqueado en la red del invitado
    startSafetyTimeoutRef.current = window.setTimeout(() => {
      clearStartTimers();
      if (statusRef.current === 'starting') {
        setGateStatus('entered');
      }
    }, 9000);
  };

  return (
    <div
      aria-hidden={status === 'entered'}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-300 ${
        status === 'entered' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      style={{
        background:
          'linear-gradient(180deg, #0369A1 0%, #0284C7 34%, #38BDF8 66%, #BAE6FD 90%, #FEF3C7 100%)',
      }}
    >
      <div className="flex max-w-[380px] flex-col items-center">
        <p
          className="-rotate-2 text-[#FDE047]"
          style={{
            fontFamily: "'Kaushan Script', cursive",
            fontSize: 'clamp(1.65rem, 6vw, 2.35rem)',
            textShadow: '0 3px 14px rgba(3, 69, 115, 0.55)',
          }}
        >
          ¡Oiga, mire, vea!
        </p>

        <h1
          className="mt-1 leading-[0.98] tracking-[-0.025em] text-[#FFFDF7]"
          style={{
            fontFamily: "'Bagel Fat One', system-ui, sans-serif",
            fontSize: 'clamp(2.35rem, 9.2vw, 3.6rem)',
            textShadow: '0 4px 18px rgba(3, 69, 115, 0.52), 0 2px 0 rgba(3, 69, 115, 0.42)',
          }}
        >
          Te llegó una invitación
        </h1>

        <p
          className="mt-3 text-sm font-semibold text-[#FFFDF7]/95 sm:text-base"
          style={{
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            textShadow: '0 2px 10px rgba(3, 69, 115, 0.55)',
          }}
        >
          Sube el volumen para vivirla con sabor caleño
        </p>

        <button
          type="button"
          onClick={handleEnterWithMusic}
          disabled={status === 'starting'}
          className="mt-8 inline-flex min-w-[244px] items-center justify-center gap-2.5 rounded-2xl px-7 py-4 text-lg font-extrabold tracking-tight text-[#2A1522] shadow-[0_12px_28px_rgba(3,69,115,0.42),0_3px_0_rgba(180,83,9,0.92)] transition-transform active:scale-95 hover:scale-[1.03] disabled:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFDF7]"
          style={{
            background: 'linear-gradient(180deg, #FEF08A 0%, #FACC15 58%, #F59E0B 100%)',
            fontFamily: "'Bricolage Grotesque', system-ui, sans-serif",
          }}
        >
          {status === 'loading' ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-[#92400E]" aria-hidden="true" />
              <span>Cargando música...</span>
            </>
          ) : status === 'starting' ? (
            <>
              <Music2 className="h-5 w-5 animate-bounce text-[#92400E]" aria-hidden="true" />
              <span>Iniciando salsa...</span>
            </>
          ) : (
            <>
              <Play className="h-5 w-5 fill-[#2A1522] text-[#2A1522]" aria-hidden="true" />
              <span>Abrir con música</span>
            </>
          )}
        </button>

        <p
          className="mt-3 min-h-[20px] text-xs font-medium text-[#FFFDF7]/90"
          style={{
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            textShadow: '0 1px 6px rgba(3, 69, 115, 0.5)',
          }}
        >
          {status === 'loading'
            ? 'Precargando la canción para que suene desde el primer segundo'
            : status === 'starting'
              ? 'Activando el sonido antes de abrir la primera escena...'
              : '¡Canción lista! Toca el botón para empezar'}
        </p>
      </div>
    </div>
  );
}
