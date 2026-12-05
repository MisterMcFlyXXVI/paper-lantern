import type { Theme } from '../lib/theme';
import { FernMushroomFlourish, IvyFlourish } from './Flourishes';
import { Proscenium } from '../themes/circus/CircusFrames';
import { GreenRoomWindow } from '../themes/greenroom/GreenRoomFrames';

/**
 * Room architecture around the Continue Reading card, per room:
 *   Great Green Room: a mullioned Midnight Window frame (src/themes/greenroom).
 *   Circus McGurkus: a bulging Seussian proscenium arch (src/themes/circus).
 *   Shire Meadow / Midnight Woods: ivy, ferns and fireflies.
 * The painted rooms themselves are the .room-art backdrop (themes.css).
 */
export function ContinueDecor({ theme }: { theme: Theme }) {
  if (theme === 'greenroom') return <GreenRoomWindow />;
  if (theme === 'circus') return <Proscenium />;
  return (
    <>
      <IvyFlourish className="absolute -right-2 -top-6 h-[58px] w-[116px] sm:h-[68px] sm:w-[136px]" />
      <FernMushroomFlourish className="absolute -bottom-1 right-24 hidden h-[44px] w-[80px] sm:block" />
    </>
  );
}
