import { createSlice } from '@reduxjs/toolkit';

// Server settings the UI needs, seeded by the root layout (app/layout.tsx).
export type ConfigState = {
  // On the shared DEMO_KEY (~10 requests/hour), skip per-item detail lookups.
  demoKey: boolean;
};

const slice = createSlice({
  name: 'config',
  initialState: { demoKey: false } as ConfigState,
  reducers: {},
});

export default slice.reducer;
