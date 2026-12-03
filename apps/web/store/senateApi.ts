import { createApi } from '@reduxjs/toolkit/query/react';
import { apiBaseQuery } from '@congress/api/base';
import type { RollCall, SenateVoteList } from '@/lib/votes';

// The only hand-written endpoints: Senate roll calls aren't in the congress.gov API
// (so not in its OpenAPI spec). The server parses senate.gov XML into JSON
// (app/api/vote/senate, app/api/votes/senate).
export const senateApi = createApi({
  reducerPath: 'senateApi',
  baseQuery: apiBaseQuery('/api'),
  keepUnusedDataFor: 300,
  endpoints: (build) => ({
    getSenateVote: build.query<RollCall, { congress: number; session: number; roll: number }>({
      query: ({ congress, session, roll }) => `vote/senate/${congress}/${session}/${roll}`,
    }),
    getSenateVoteList: build.query<SenateVoteList, { congress: number; session: number }>({
      query: ({ congress, session }) => `votes/senate/${congress}/${session}`,
    }),
  }),
});

export const { useGetSenateVoteQuery, useGetSenateVoteListQuery } = senateApi;
