import { Overview } from '@/components/homepage';
import { PublicHome } from '@/components/public-home';
import { NodeHome } from '@/components/wallet-pages';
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
