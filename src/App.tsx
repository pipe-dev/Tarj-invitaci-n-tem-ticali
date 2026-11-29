import { CaliAnimatedStage } from './components/CaliAnimatedStage';
import { YouTubeMusicPlayer } from './components/YouTubeMusicPlayer';

export default function App() {
  return (
    <main className="relative w-full h-dvh overflow-hidden bg-[#090617]">
      <CaliAnimatedStage />
      <YouTubeMusicPlayer />
    </main>
  );
}
