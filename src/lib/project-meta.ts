export const STAGES = [
  { key: 'idea',     label: 'Idea' },
  { key: 'building', label: 'Building' },
  { key: 'testing',  label: 'Testing' },
  { key: 'launched', label: 'Launched' },
];

export const COMMITMENTS = [
  { key: 'session',  label: 'One session' },
  { key: 'weekend',  label: 'A weekend' },
  { key: 'ongoing',  label: 'Ongoing' },
];

export const STAGE_LABEL: Record<string, string> =
  Object.fromEntries(STAGES.map(s => [s.key, s.label]));
export const COMMIT_LABEL: Record<string, string> =
  Object.fromEntries(COMMITMENTS.map(c => [c.key, c.label]));