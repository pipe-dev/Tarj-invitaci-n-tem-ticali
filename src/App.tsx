import { CaliAnimatedStage } from './components/CaliAnimatedStage';
import { YouTubeMusicPlayer } from './components/YouTubeMusicPlayer';

export default function App() {
  return (
    <main className="w-full min-h-dvh bg-[#090617]">
      <YouTubeMusicPlayer />
      <CaliAnimatedStage />
    </main>
  );
}
