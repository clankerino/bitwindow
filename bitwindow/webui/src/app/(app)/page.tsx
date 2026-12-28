import { Overview } from '@/components/homepage';
import { NodeHome, PublicHome } from '@/components/wallet-pages';
import { publicMode } from '@/lib/mode';

export default function HomePage() {
  return publicMode ? (
    <PublicHome />
  ) : (
    <NodeHome>
      <Overview />
    </NodeHome>
  );
}
