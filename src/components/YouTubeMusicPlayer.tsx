import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { EVENT_INFO } from '../utils/partyLogic';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  setPlaybackQuality?: (suggestedQuality: string) => void;
  setPlaybackQualityRange?: (minQuality: string, maxQuality: string) => void;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  destroy: () => void;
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

export function YouTubeMusicPlayer() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const userMutedRef = useRef(false);
  const unmutedPlayingRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [userMuted, setUserMuted] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);

  // URL de embed pre-armada desde el primer frame en calidad mínima (144p / tiny) y precarga inmediata
  const embedSrc = useMemo(() => {
    const id = EVENT_INFO.youtubeVideoId;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const params = new URLSearchParams({
      enablejsapi: '1',
      autoplay: '1',
      mute: '1',
      playsinline: '1',
      controls: '0',
      disablekb: '1',
      fs: '0',
      iv_load_policy: '3',
      modestbranding: '1',
      rel: '0',
      loop: '1',
      playlist: id,
      vq: 'tiny',
      origin,
    });
    return `https://www.youtube.com/embed/${id}?${params.toString()}`;
  }, []);

  useEffect(() => {
    let disposed = false;
    let checkTimer: number | null = null;
    let pollTimer: number | null = null;

    const sendIframeCmd = (func: string, args: unknown[] = []) => {
      try {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func, args }),
          '*'
        );
      } catch {
        // Ignore cross-origin postMessage readiness errors
      }
    };

    const forceLowestQuality = (player?: YTPlayerInstance | null) => {
      try {
        player?.setPlaybackQuality?.('tiny');
        player?.setPlaybackQualityRange?.('tiny', 'tiny');
      } catch {
        // Ignore quality lock errors
      }
      sendIframeCmd('setPlaybackQuality', ['tiny']);
    };

    const tryStartWithSound = () => {
      if (userMutedRef.current) return;
      const player = playerRef.current;

      // Mandar comando directo al iframe incluso antes de que termine el handshake de YT.Player
      sendIframeCmd('setPlaybackQuality', ['tiny']);
      sendIframeCmd('unMute');
      sendIframeCmd('setVolume', [85]);
      sendIframeCmd('playVideo');

      if (!player || !playerReadyRef.current) return;
      try {
        forceLowestQuality(player);
        player.unMute();
        player.setVolume(85);
        player.playVideo();
      } catch {
        // Ignore transient YouTube API readiness exceptions
      }
    };

    const handleUserGesture = (event: Event) => {
      if (userMutedRef.current || unmutedPlayingRef.current) return;
      if (
        toggleBtnRef.current &&
        event.target instanceof Node &&
        toggleBtnRef.current.contains(event.target)
      ) {
        return;
      }
      tryStartWithSound();
    };

    // Fase de captura para desbloquear audio al instante incluso al tocar la bandera de Cali
    const captureOpts: AddEventListenerOptions = { capture: true, passive: true };

    const attachGestureListeners = () => {
      window.addEventListener('pointerdown', handleUserGesture, captureOpts);
      window.addEventListener('touchstart', handleUserGesture, captureOpts);
      window.addEventListener('click', handleUserGesture, captureOpts);
      window.addEventListener('keydown', handleUserGesture, captureOpts);
      window.addEventListener('wheel', handleUserGesture, captureOpts);
    };

    const detachGestureListeners = () => {
      window.removeEventListener('pointerdown', handleUserGesture, true);
      window.removeEventListener('touchstart', handleUserGesture, true);
      window.removeEventListener('click', handleUserGesture, true);
      window.removeEventListener('keydown', handleUserGesture, true);
      window.removeEventListener('wheel', handleUserGesture, true);
    };

    const attachPlayerToIframe = () => {
      if (disposed || playerRef.current || !iframeRef.current || !window.YT?.Player) return;

      const player = new window.YT.Player(iframeRef.current, {
        events: {
          onReady: (event) => {
            if (disposed) return;
            playerRef.current = event.target;
            playerReadyRef.current = true;

            // Forzar inmediatamente 144p (tiny) y sonido desde el arranque
            forceLowestQuality(event.target);
            tryStartWithSound();

            // Verificación rápida: si el navegador bloqueó sonido (pausado/sin arrancar), precargar en silencio en 144p sin interrumpir si ya está cargando con sonido
            checkTimer = window.setTimeout(() => {
              if (disposed || userMutedRef.current) return;
              try {
                const state = event.target.getPlayerState();
                const muted = event.target.isMuted();
                if (state === YT_PLAYING && !muted) {
                  unmutedPlayingRef.current = true;
                  setIsPlaying(true);
                  setNeedsGesture(false);
                  detachGestureListeners();
                } else if (state === YT_BUFFERING && !muted) {
                  // Sigue cargando con sonido permitido: no silenciar
                  return;
                } else {
                  forceLowestQuality(event.target);
                  event.target.mute();
                  event.target.playVideo();
                  setNeedsGesture(true);
                }
              } catch {
                setNeedsGesture(true);
              }
            }, 420);
          },
          onStateChange: (event) => {
            if (disposed) return;

            if (event.data === YT_BUFFERING) {
              forceLowestQuality(event.target);
              return;
            }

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
              forceLowestQuality(event.target);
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
            } else if (event.data === YT_PAUSED) {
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
      attachPlayerToIframe();
    } else {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        attachPlayerToIframe();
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

      // Verificación breve por si la API terminó de cargar justo antes de registrar el callback
      pollTimer = window.setInterval(() => {
        if (disposed || playerRef.current) {
          if (pollTimer !== null) window.clearInterval(pollTimer);
          return;
        }
        if (window.YT?.Player) {
          if (pollTimer !== null) window.clearInterval(pollTimer);
          attachPlayerToIframe();
        }
      }, 120);
    }

    return () => {
      disposed = true;
      detachGestureListeners();
      if (checkTimer !== null) window.clearTimeout(checkTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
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

    if (isPlaying && !userMuted) {
      userMutedRef.current = true;
      unmutedPlayingRef.current = false;
      setUserMuted(true);
      setIsPlaying(false);
      setNeedsGesture(false);
      try {
        player?.pauseVideo();
      } catch {
        // Ignore pause error
      }
      try {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
          '*'
        );
      } catch {
        // Ignore postMessage error
      }
    } else {
      userMutedRef.current = false;
      setUserMuted(false);
      setNeedsGesture(false);
      try {
        player?.setPlaybackQuality?.('tiny');
        player?.unMute();
        player?.setVolume(85);
        player?.playVideo();
      } catch {
        // Ignore play error
      }
      try {
        const win = iframeRef.current?.contentWindow;
        if (win) {
          win.postMessage(
            JSON.stringify({ event: 'command', func: 'setPlaybackQuality', args: ['tiny'] }),
            '*'
          );
          win.postMessage(JSON.stringify({ event: 'command', func: 'unMute', args: [] }), '*');
          win.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [85] }), '*');
          win.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
        }
      } catch {
        // Ignore postMessage error
      }
    }
  };

  return (
    <>
      {/* Iframe dentro del viewport (144x81) invisible para evitar throttling del navegador y forzar stream 144p al instante */}
      <iframe
        ref={iframeRef}
        id="cali-yt-audio-player"
        title="Música de fondo de la invitación"
        src={embedSrc}
        width={144}
        height={81}
        allow="autoplay; encrypted-media"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-0 z-0 h-[81px] w-[144px] border-0 opacity-[0.001]"
      />

      {/* Botón discreto flotante para activar o silenciar la música */}
      <button
        ref={toggleBtnRef}
        type="button"
        onClick={handleToggleMusic}
        aria-label={isPlaying ? 'Pausar música' : 'Activar música'}
        className="fixed top-4 left-4 z-30 inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#090617]/55 px-3 py-2.5 text-[#FFFDF7] backdrop-blur-md shadow-[0_6px_20px_rgba(9,6,23,0.45)] transition-transform hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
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
