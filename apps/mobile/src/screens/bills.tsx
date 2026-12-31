import { stageText } from '@congress/core/bills';
import { stageClass } from '@congress/core/status';
import { Pill, type PillTone } from '@congress/ui';

// Bill pieces the other screens share: search's row label and the fingerprint's stage pill.

export const BillStage = ({ stage }: { stage: string }) => <Pill tone={(stageClass(stage) || 'neutral') as PillTone}>{stageText(stage)}</Pill>;

// What a row reads out, in order, without doubled full stops.
export const rowLabel = (parts: (string | false | null | undefined)[]) =>
  parts
    .filter(Boolean)
    .map((p) => (p as string).replace(/\.$/, ''))
    .join('. ');
