'use client';

import { useState } from 'react';
import { portraitAlt } from './RecordHero.types';

// RecordHero's picture: a gold rule around a 4:5 box that is there before the picture is,
// so nothing moves when it arrives. A picture that fails leaves nothing, and the band lays
// itself out without one (it looks for data-portrait).
export function RecordPortrait({ url, name }: { url: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div data-portrait="" className="peer shrink-0 border border-gold-rule p-1">
      <div className="aspect-4/5 w-32.5 tablet:w-37.5 desktop:w-42.5">
        <img
          // one that failed before React was listening has no error event to give
          ref={(img) => {
            if (img?.complete && !img.naturalWidth) setFailed(true);
          }}
          src={url}
          alt={portraitAlt(name)}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      </div>
    </div>
  );
}
