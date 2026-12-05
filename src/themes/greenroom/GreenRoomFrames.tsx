/**
 * The Great Green Room, layered over the painted room (public/themes/greenroom-bg-*):
 * the painting already has the night window, the moon and the hearth, so the
 * interface adds no stickers of its own. Continue Reading is framed as a deep
 * Midnight Window Indigo (#17243E) window with mullioned side lights and an
 * oak sill; the honey-oak bookcase is drawn in CSS (themes.css).
 */

/** A narrow mullioned side light down one edge of the window card. */
function SideLight({ side }: { side: 'left' | 'right' }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-y-0 ${side === 'left' ? 'left-0' : 'right-0'} w-[30px]`}
    >
      {/* the panes: deep night glass */}
      <span className="absolute inset-0 bg-[linear-gradient(180deg,#22345a_0%,#17243e_60%,#121c32_100%)]" />
      {/* the vertical mullion dividing it from the main pane */}
      <span className={`absolute inset-y-0 w-[6px] border-x-2 border-[#161412] bg-[#17243e] ${side === 'left' ? 'right-0' : 'left-0'}`} />
      {/* glazing bars across the side light */}
      <span className="absolute inset-x-0 top-1/3 h-[5px] border-y-2 border-[#161412] bg-[#17243e]" />
      <span className="absolute inset-x-0 top-2/3 h-[5px] border-y-2 border-[#161412] bg-[#17243e]" />
    </span>
  );
}

/** The decorations inside the Continue Reading window. */
export function GreenRoomWindow() {
  return (
    <>
      <SideLight side="left" />
      <SideLight side="right" />
      {/* the oak window sill */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-[24px] -left-[18px] -right-[18px] h-[12px] rounded-[2px] border-2 border-[#161412] bg-[linear-gradient(180deg,#dba552_0_4px,#c98c36_4px)] shadow-[0_6px_10px_rgba(6,22,12,0.35)]"
      />
    </>
  );
}
