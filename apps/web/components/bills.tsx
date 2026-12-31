'use client';

import { Pill, type PillTone } from '@congress/ui';
import { stageClass } from '@congress/core/status';
import { stageText } from '@congress/core/bills';

// Bill pieces shared by the bill page's tabs and the fingerprint.

export { sponsorName, sponsorTag, stageText, type BillLike, type SponsorLike } from '@congress/core/bills';

export const BillStage = ({ stage }: { stage: string }) => <Pill tone={(stageClass(stage) || 'neutral') as PillTone}>{stageText(stage)}</Pill>;
