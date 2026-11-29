import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { EVENT_INFO } from '../utils/partyLogic';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getIframe?: () => HTMLIFrameElement;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      height?: string | number;
      width?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YT_PLAYING = 1;
const YT_ENDED = 0;

export function YouTubeMusicPlayer() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const userMutedRef = useRef(false);
  const unmutedPlayingRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [userMuted, setUserMuted] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);

  useEffect(() => {
    let disposed = false;
    let checkTimer: number | null = null;
    let fallbackTimer: number | null = null;

    const tryStartWithSound = () => {
      const player = playerRef.current;
      if (!player || !playerReadyRef.current || userMutedRef.current) return;
      try {
        player.unMute();
        player.setVolume(80);
        player.playVideo();
      } catch {
        // Ignore transient YouTube API readiness exceptions
      }
    };

    const handleUserGesture = () => {
      if (userMutedRef.current || unmutedPlayingRef.current) return;
      tryStartWithSound();
    };

    const attachGestureListeners = () => {
      window.addEventListener('pointerdown', handleUserGesture, { passive: true });
      window.addEventListener('touchend', handleUserGesture, { passive: true });
      window.addEventListener('click', handleUserGesture, { passive: true });
      window.addEventListener('keydown', handleUserGesture, { passive: true });
      window.addEventListener('wheel', handleUserGesture, { passive: true });
    };

    const detachGestureListeners = () => {
      window.removeEventListener('pointerdown', handleUserGesture);
      window.removeEventListener('touchend', handleUserGesture);
      window.removeEventListener('click', handleUserGesture);
      window.removeEventListener('keydown', handleUserGesture);
      window.removeEventListener('wheel', handleUserGesture);
    };

    const createPlayer = () => {
      if (disposed || !hostRef.current || !window.YT?.Player) return;
      // Crear un div interno dedicado para que YT.Player lo reemplace sin tocar el contenedor de React
      const mountNode = document.createElement('div');
      hostRef.current.innerHTML = '';
      hostRef.current.appendChild(mountNode);

      const player = new window.YT.Player(mountNode, {
        width: 200,
        height: 200,
        videoId: EVENT_INFO.youtubeVideoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          loop: 1,
          modestbranding: 1,
          playsinline: 1,
          playlist: EVENT_INFO.youtubeVideoId,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (disposed) return;
            playerRef.current = event.target;
            playerReadyRef.current = true;

            try {
              const iframe = event.target.getIframe?.();
              if (iframe) {
                iframe.setAttribute('allow', 'autoplay; encrypted-media');
                iframe.setAttribute('tabindex', '-1');
                iframe.setAttribute('aria-hidden', 'true');
              }
            } catch {
              // Ignore iframe attribute access restrictions
            }

            // Intentar reproducir inmediatamente con sonido al entrar
            tryStartWithSound();

            // Verificar si el navegador bloqueó el autoplay con sonido
            checkTimer = window.setTimeout(() => {
              if (disposed || userMutedRef.current) return;
              try {
                const state = event.target.getPlayerState();
                const playingAudible = state === YT_PLAYING && !event.target.isMuted();
                if (playingAudible) {
                  unmutedPlayingRef.current = true;
                  setIsPlaying(true);
                  setNeedsGesture(false);
                  detachGestureListeners();
                } else {
                  // Pre-cargar en silencio y esperar la primera interacción del usuario
                  event.target.mute();
                  event.target.playVideo();
                  setNeedsGesture(true);
                }
              } catch {
                setNeedsGesture(true);
              }
            }, 750);
          },
          onStateChange: (event) => {
            if (disposed) return;
            if (event.data === YT_ENDED) {
              try {
                event.target.seekTo(0, true);
                event.target.playVideo();
              } catch {
                // Ignore seek error
              }
              return;
            }

            if (event.data === YT_PLAYING) {
              try {
                const muted = event.target.isMuted();
                if (!muted && !userMutedRef.current) {
                  unmutedPlayingRef.current = true;
                  setIsPlaying(true);
                  setNeedsGesture(false);
                  detachGestureListeners();
                } else if (muted && !userMutedRef.current) {
                  setIsPlaying(false);
                  setNeedsGesture(true);
                }
              } catch {
                // Ignore mute check error
              }
            } else if (event.data === 2) {
              unmutedPlayingRef.current = false;
              setIsPlaying(false);
            }
          },
        },
      });

      playerRef.current = player;
    };

    attachGestureListeners();

    if (window.YT?.Player) {
      createPlayer();
    } else {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        createPlayer();
      };

      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existingScript) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        document.head.appendChild(script);
      } else {
        // Si el script ya estaba cargado pero todavía inicializando, reintentar breve
        fallbackTimer = window.setTimeout(() => {
          if (!disposed && !playerReadyRef.current && window.YT?.Player) {
            createPlayer();
          }
        }, 600);
      }
    }

    return () => {
      disposed = true;
      detachGestureListeners();
      if (checkTimer !== null) window.clearTimeout(checkTimer);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
      playerReadyRef.current = false;
    };
  }, []);

  const handleToggleMusic = () => {
    const player = playerRef.current;
    if (!player || !playerReadyRef.current) return;

    if (isPlaying && !userMuted) {
      userMutedRef.current = true;
      unmutedPlayingRef.current = false;
      setUserMuted(true);
      setIsPlaying(false);
      setNeedsGesture(false);
      try {
        player.pauseVideo();
      } catch {
        // Ignore pause error
      }
    } else {
      userMutedRef.current = false;
      setUserMuted(false);
      setNeedsGesture(false);
      try {
        player.unMute();
        player.setVolume(80);
        player.playVideo();
      } catch {
        // Ignore play error
      }
    }
  };

  return (
    <>
      {/* Reproductor de YouTube invisible (solo audio, nunca visible en pantalla) */}
      <div
        ref={hostRef}
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] -top-[9999px] w-[200px] h-[200px] opacity-[0.001] overflow-hidden"
      />

      {/* Botón discreto flotante para activar o silenciar la música */}
      <button
        type="button"
        onClick={handleToggleMusic}
        aria-label={isPlaying ? 'Pausar música' : 'Activar música'}
        className="fixed top-4 right-4 z-30 inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#090617]/55 px-3 py-2.5 text-[#FFFDF7] backdrop-blur-md shadow-[0_6px_20px_rgba(9,6,23,0.45)] transition-transform hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
      >
        {isPlaying ? (
          <Volume2 className="h-4 w-4 text-[#FDE047]" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4 text-[#FBCFE8]" aria-hidden="true" />
        )}
        {needsGesture && !userMuted && !isPlaying && (
          <span
            className="pr-1 text-xs font-semibold tracking-tight text-[#FFFDF7]"
            style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
          >
            Activar música
          </span>
        )}
      </button>
    </>
  );
}
