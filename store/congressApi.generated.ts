import { emptyApi as api } from "./emptyApi";
export const addTagTypes = [
  "bill",
  "amendments",
  "summaries",
  "congress",
  "member",
  "house-vote",
  "committee",
  "committee-report",
  "committee-print",
  "committee-meeting",
  "hearing",
  "congressional-record",
  "daily-congressional-record",
  "bound-congressional-record",
  "house-communication",
  "house-requirement",
  "senate-communication",
  "nomination",
  "crsreport",
  "treaty",
] as const;
const injectedRtkApi = api
  .enhanceEndpoints({
    addTagTypes,
  })
  .injectEndpoints({
    endpoints: (build) => ({
      getBills: build.query<GetBillsApiResponse, GetBillsApiArg>({
        query: (queryArg) => ({
          url: `/bill`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillsByCongress: build.query<
        GetBillsByCongressApiResponse,
        GetBillsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillsByCongressAndBillType: build.query<
        GetBillsByCongressAndBillTypeApiResponse,
        GetBillsByCongressAndBillTypeApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["bill"],
      }),
      getBill: build.query<GetBillApiResponse, GetBillApiArg>({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillActions: build.query<
        GetBillActionsApiResponse,
        GetBillActionsApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/actions`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillAmendments: build.query<
        GetBillAmendmentsApiResponse,
        GetBillAmendmentsApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/amendments`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillCommittees: build.query<
        GetBillCommitteesApiResponse,
        GetBillCommitteesApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/committees`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillCosponsors: build.query<
        GetBillCosponsorsApiResponse,
        GetBillCosponsorsApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/cosponsors`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillRelatedBills: build.query<
        GetBillRelatedBillsApiResponse,
        GetBillRelatedBillsApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/relatedbills`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillSubjects: build.query<
        GetBillSubjectsApiResponse,
        GetBillSubjectsApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/subjects`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillSummaries: build.query<
        GetBillSummariesApiResponse,
        GetBillSummariesApiArg
      >({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/summaries`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillTexts: build.query<GetBillTextsApiResponse, GetBillTextsApiArg>({
        query: (queryArg) => ({
          url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/text`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bill"],
      }),
      getBillTitles: build.query<GetBillTitlesApiResponse, GetBillTitlesApiArg>(
        {
          query: (queryArg) => ({
            url: `/bill/${queryArg.congress}/${queryArg.billType}/${queryArg.billNumber}/titles`,
            params: {
              offset: queryArg.offset,
              limit: queryArg.limit,
              fromDateTime: queryArg.fromDateTime,
              toDateTime: queryArg.toDateTime,
            },
          }),
          providesTags: ["bill"],
        },
      ),
      getLawsByCongress: build.query<
        GetLawsByCongressApiResponse,
        GetLawsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/law/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["bill"],
      }),
      getLawsByCongressAndLawType: build.query<
        GetLawsByCongressAndLawTypeApiResponse,
        GetLawsByCongressAndLawTypeApiArg
      >({
        query: (queryArg) => ({
          url: `/law/${queryArg.congress}/${queryArg.lawType}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["bill"],
      }),
      getLaw: build.query<GetLawApiResponse, GetLawApiArg>({
        query: (queryArg) => ({
          url: `/law/${queryArg.congress}/${queryArg.lawType}/${queryArg.lawNumber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bill"],
      }),
      getAmendments: build.query<GetAmendmentsApiResponse, GetAmendmentsApiArg>(
        {
          query: (queryArg) => ({
            url: `/amendment`,
            params: {
              offset: queryArg.offset,
              limit: queryArg.limit,
              fromDateTime: queryArg.fromDateTime,
              toDateTime: queryArg.toDateTime,
            },
          }),
          providesTags: ["amendments"],
        },
      ),
      getAmendmentsByCongress: build.query<
        GetAmendmentsByCongressApiResponse,
        GetAmendmentsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/amendment/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["amendments"],
      }),
      getAmendmentsByCongressAndType: build.query<
        GetAmendmentsByCongressAndTypeApiResponse,
        GetAmendmentsByCongressAndTypeApiArg
      >({
        query: (queryArg) => ({
          url: `/amendment/${queryArg.congress}/${queryArg.amendmentType}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["amendments"],
      }),
      getAmendment: build.query<GetAmendmentApiResponse, GetAmendmentApiArg>({
        query: (queryArg) => ({
          url: `/amendment/${queryArg.congress}/${queryArg.amendmentType}/${queryArg.amendmentNumber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["amendments"],
      }),
      getAmendmentActions: build.query<
        GetAmendmentActionsApiResponse,
        GetAmendmentActionsApiArg
      >({
        query: (queryArg) => ({
          url: `/amendment/${queryArg.congress}/${queryArg.amendmentType}/${queryArg.amendmentNumber}/actions`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["amendments"],
      }),
      getAmendmentCosponsors: build.query<
        GetAmendmentCosponsorsApiResponse,
        GetAmendmentCosponsorsApiArg
      >({
        query: (queryArg) => ({
          url: `/amendment/${queryArg.congress}/${queryArg.amendmentType}/${queryArg.amendmentNumber}/cosponsors`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["amendments"],
      }),
      getAmendmentAmendments: build.query<
        GetAmendmentAmendmentsApiResponse,
        GetAmendmentAmendmentsApiArg
      >({
        query: (queryArg) => ({
          url: `/amendment/${queryArg.congress}/${queryArg.amendmentType}/${queryArg.amendmentNumber}/amendments`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["amendments"],
      }),
      geAmendmentTexts: build.query<
        GeAmendmentTextsApiResponse,
        GeAmendmentTextsApiArg
      >({
        query: (queryArg) => ({
          url: `/amendment/${queryArg.congress}/${queryArg.amendmentType}/${queryArg.amendmentNumber}/text`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["amendments"],
      }),
      getSummaries: build.query<GetSummariesApiResponse, GetSummariesApiArg>({
        query: (queryArg) => ({
          url: `/summaries`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["summaries"],
      }),
      getSummariesByCongress: build.query<
        GetSummariesByCongressApiResponse,
        GetSummariesByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/summaries/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["summaries"],
      }),
      getSummariesByCongressAndBillType: build.query<
        GetSummariesByCongressAndBillTypeApiResponse,
        GetSummariesByCongressAndBillTypeApiArg
      >({
        query: (queryArg) => ({
          url: `/summaries/${queryArg.congress}/${queryArg.billType}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
            sort: queryArg.sort,
          },
        }),
        providesTags: ["summaries"],
      }),
      getCongresses: build.query<GetCongressesApiResponse, GetCongressesApiArg>(
        {
          query: (queryArg) => ({
            url: `/congress`,
            params: {
              offset: queryArg.offset,
              limit: queryArg.limit,
            },
          }),
          providesTags: ["congress"],
        },
      ),
      getCongressByNumber: build.query<
        GetCongressByNumberApiResponse,
        GetCongressByNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/congress/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["congress"],
      }),
      getCurrentCongress: build.query<
        GetCurrentCongressApiResponse,
        GetCurrentCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/congress/current`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["congress"],
      }),
      getMembers: build.query<GetMembersApiResponse, GetMembersApiArg>({
        query: (queryArg) => ({
          url: `/member`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
            currentMember: queryArg.currentMember,
          },
        }),
        providesTags: ["member"],
      }),
      getMemberByBioguideId: build.query<
        GetMemberByBioguideIdApiResponse,
        GetMemberByBioguideIdApiArg
      >({
        query: (queryArg) => ({ url: `/member/${queryArg.bioguideId}` }),
        providesTags: ["member"],
      }),
      getMemberSponsoredLegislation: build.query<
        GetMemberSponsoredLegislationApiResponse,
        GetMemberSponsoredLegislationApiArg
      >({
        query: (queryArg) => ({
          url: `/member/${queryArg.bioguideId}/sponsored-legislation`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["member"],
      }),
      getMemberCosponsoredLegislation: build.query<
        GetMemberCosponsoredLegislationApiResponse,
        GetMemberCosponsoredLegislationApiArg
      >({
        query: (queryArg) => ({
          url: `/member/${queryArg.bioguideId}/cosponsored-legislation`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["member"],
      }),
      getMembersByCongressNumber: build.query<
        GetMembersByCongressNumberApiResponse,
        GetMembersByCongressNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/member/congress/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            currentMember: queryArg.currentMember,
          },
        }),
        providesTags: ["member"],
      }),
      getMembersByStateCode: build.query<
        GetMembersByStateCodeApiResponse,
        GetMembersByStateCodeApiArg
      >({
        query: (queryArg) => ({
          url: `/member/${queryArg.stateCode}`,
          params: {
            limit: queryArg.limit,
            currentMember: queryArg.currentMember,
          },
        }),
        providesTags: ["member"],
      }),
      getMembersByStateAndDistrict: build.query<
        GetMembersByStateAndDistrictApiResponse,
        GetMembersByStateAndDistrictApiArg
      >({
        query: (queryArg) => ({
          url: `/member/${queryArg.stateCode}/${queryArg.district}`,
          params: {
            currentMember: queryArg.currentMember,
          },
        }),
        providesTags: ["member"],
      }),
      getMembersByCongressStateAndDistrict: build.query<
        GetMembersByCongressStateAndDistrictApiResponse,
        GetMembersByCongressStateAndDistrictApiArg
      >({
        query: (queryArg) => ({
          url: `/member/congress/${queryArg.congress}/${queryArg.stateCode}/${queryArg.district}`,
          params: {
            currentMember: queryArg.currentMember,
          },
        }),
        providesTags: ["member"],
      }),
      getHouseVotes: build.query<GetHouseVotesApiResponse, GetHouseVotesApiArg>(
        {
          query: (queryArg) => ({
            url: `/house-vote`,
            params: {
              offset: queryArg.offset,
              limit: queryArg.limit,
            },
          }),
          providesTags: ["house-vote"],
        },
      ),
      getHouseVotesByCongress: build.query<
        GetHouseVotesByCongressApiResponse,
        GetHouseVotesByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/house-vote/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-vote"],
      }),
      getHouseVotesByCongressAndSession: build.query<
        GetHouseVotesByCongressAndSessionApiResponse,
        GetHouseVotesByCongressAndSessionApiArg
      >({
        query: (queryArg) => ({
          url: `/house-vote/${queryArg.congress}/${queryArg.session}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-vote"],
      }),
      getHouseVoteByCongressSessionAndVoteNumber: build.query<
        GetHouseVoteByCongressSessionAndVoteNumberApiResponse,
        GetHouseVoteByCongressSessionAndVoteNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/house-vote/${queryArg.congress}/${queryArg.session}/${queryArg.voteNumber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-vote"],
      }),
      getHouseVoteMemberVotes: build.query<
        GetHouseVoteMemberVotesApiResponse,
        GetHouseVoteMemberVotesApiArg
      >({
        query: (queryArg) => ({
          url: `/house-vote/${queryArg.congress}/${queryArg.session}/${queryArg.voteNumber}/members`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-vote"],
      }),
      getCommittees: build.query<GetCommitteesApiResponse, GetCommitteesApiArg>(
        {
          query: (queryArg) => ({
            url: `/committee`,
            params: {
              offset: queryArg.offset,
              limit: queryArg.limit,
              fromDateTime: queryArg.fromDateTime,
              toDateTime: queryArg.toDateTime,
            },
          }),
          providesTags: ["committee"],
        },
      ),
      getCommitteesByChamber: build.query<
        GetCommitteesByChamberApiResponse,
        GetCommitteesByChamberApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.chamber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee"],
      }),
      getCommitteesByCongress: build.query<
        GetCommitteesByCongressApiResponse,
        GetCommitteesByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee"],
      }),
      getCommitteesByCongressAndChamber: build.query<
        GetCommitteesByCongressAndChamberApiResponse,
        GetCommitteesByCongressAndChamberApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.congress}/${queryArg.chamber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee"],
      }),
      getCommitteeByChamberAndCode: build.query<
        GetCommitteeByChamberAndCodeApiResponse,
        GetCommitteeByChamberAndCodeApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.chamber}/${queryArg.committeeCode}`,
        }),
        providesTags: ["committee"],
      }),
      getCommitteeByCongressChamberAndCode: build.query<
        GetCommitteeByCongressChamberAndCodeApiResponse,
        GetCommitteeByCongressChamberAndCodeApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.congress}/${queryArg.chamber}/${queryArg.committeeCode}`,
        }),
        providesTags: ["committee"],
      }),
      getCommitteeBills: build.query<
        GetCommitteeBillsApiResponse,
        GetCommitteeBillsApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.chamber}/${queryArg.committeeCode}/bills`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee"],
      }),
      getCommitteeReportsByCommittee: build.query<
        GetCommitteeReportsByCommitteeApiResponse,
        GetCommitteeReportsByCommitteeApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.chamber}/${queryArg.committeeCode}/reports`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee"],
      }),
      getCommitteeNominations: build.query<
        GetCommitteeNominationsApiResponse,
        GetCommitteeNominationsApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.chamber}/${queryArg.committeeCode}/nominations`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["committee"],
      }),
      getCommitteeHouseCommunications: build.query<
        GetCommitteeHouseCommunicationsApiResponse,
        GetCommitteeHouseCommunicationsApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.chamber}/${queryArg.committeeCode}/house-communication`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["committee"],
      }),
      getCommitteeSenateCommunications: build.query<
        GetCommitteeSenateCommunicationsApiResponse,
        GetCommitteeSenateCommunicationsApiArg
      >({
        query: (queryArg) => ({
          url: `/committee/${queryArg.chamber}/${queryArg.committeeCode}/senate-communication`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["committee"],
      }),
      getCommitteeReports: build.query<
        GetCommitteeReportsApiResponse,
        GetCommitteeReportsApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-report`,
          params: {
            conference: queryArg.conference,
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-report"],
      }),
      getCommitteeReportByCongress: build.query<
        GetCommitteeReportByCongressApiResponse,
        GetCommitteeReportByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-report/${queryArg.congress}`,
          params: {
            conference: queryArg.conference,
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-report"],
      }),
      getCommitteeReportsByCongressAndType: build.query<
        GetCommitteeReportsByCongressAndTypeApiResponse,
        GetCommitteeReportsByCongressAndTypeApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-report/${queryArg.congress}/${queryArg.reportType}`,
          params: {
            conference: queryArg.conference,
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-report"],
      }),
      getCommitteeReportByCongressTypeAndNumber: build.query<
        GetCommitteeReportByCongressTypeAndNumberApiResponse,
        GetCommitteeReportByCongressTypeAndNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-report/${queryArg.congress}/${queryArg.reportType}/${queryArg.reportNumber}`,
        }),
        providesTags: ["committee-report"],
      }),
      getCommitteeReportText: build.query<
        GetCommitteeReportTextApiResponse,
        GetCommitteeReportTextApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-report/${queryArg.congress}/${queryArg.reportType}/${queryArg.reportNumber}/text`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["committee-report"],
      }),
      getCommitteePrints: build.query<
        GetCommitteePrintsApiResponse,
        GetCommitteePrintsApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-print`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-print"],
      }),
      getCommitteePrintsByCongress: build.query<
        GetCommitteePrintsByCongressApiResponse,
        GetCommitteePrintsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-print/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-print"],
      }),
      getCommitteePrintsByCongressAndChamber: build.query<
        GetCommitteePrintsByCongressAndChamberApiResponse,
        GetCommitteePrintsByCongressAndChamberApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-print/${queryArg.congress}/${queryArg.chamber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-print"],
      }),
      getCommitteePrintByCongressChamberAndJacketNumber: build.query<
        GetCommitteePrintByCongressChamberAndJacketNumberApiResponse,
        GetCommitteePrintByCongressChamberAndJacketNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-print/${queryArg.congress}/${queryArg.chamber}/${queryArg.jacketNumber}`,
        }),
        providesTags: ["committee-print"],
      }),
      getCommitteePrintText: build.query<
        GetCommitteePrintTextApiResponse,
        GetCommitteePrintTextApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-print/${queryArg.congress}/${queryArg.chamber}/${queryArg.jacketNumber}/text`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["committee-print"],
      }),
      getCommitteeMeetings: build.query<
        GetCommitteeMeetingsApiResponse,
        GetCommitteeMeetingsApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-meeting`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-meeting"],
      }),
      getCommitteeMeetingsByCongress: build.query<
        GetCommitteeMeetingsByCongressApiResponse,
        GetCommitteeMeetingsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-meeting/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-meeting"],
      }),
      getCommitteeMeetingsByCongressAndChamber: build.query<
        GetCommitteeMeetingsByCongressAndChamberApiResponse,
        GetCommitteeMeetingsByCongressAndChamberApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-meeting/${queryArg.congress}/${queryArg.chamber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["committee-meeting"],
      }),
      getCommitteeMeetingByCongressChamberAndEventId: build.query<
        GetCommitteeMeetingByCongressChamberAndEventIdApiResponse,
        GetCommitteeMeetingByCongressChamberAndEventIdApiArg
      >({
        query: (queryArg) => ({
          url: `/committee-meeting/${queryArg.congress}/${queryArg.chamber}/${queryArg.eventId}`,
        }),
        providesTags: ["committee-meeting"],
      }),
      getHearings: build.query<GetHearingsApiResponse, GetHearingsApiArg>({
        query: (queryArg) => ({
          url: `/hearing`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["hearing"],
      }),
      getHearingsByCongress: build.query<
        GetHearingsByCongressApiResponse,
        GetHearingsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/hearing/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["hearing"],
      }),
      getHearingsByCongressAndChamber: build.query<
        GetHearingsByCongressAndChamberApiResponse,
        GetHearingsByCongressAndChamberApiArg
      >({
        query: (queryArg) => ({
          url: `/hearing/${queryArg.congress}/${queryArg.chamber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["hearing"],
      }),
      getHearingByCongressChamberAndJacketNumber: build.query<
        GetHearingByCongressChamberAndJacketNumberApiResponse,
        GetHearingByCongressChamberAndJacketNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/hearing/${queryArg.congress}/${queryArg.chamber}/${queryArg.jacketNumber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["hearing"],
      }),
      getCongressionalRecords: build.query<
        GetCongressionalRecordsApiResponse,
        GetCongressionalRecordsApiArg
      >({
        query: (queryArg) => ({
          url: `/congressional-record`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            y: queryArg.y,
            m: queryArg.m,
            d: queryArg.d,
          },
        }),
        providesTags: ["congressional-record"],
      }),
      getDailyCongressionalRecords: build.query<
        GetDailyCongressionalRecordsApiResponse,
        GetDailyCongressionalRecordsApiArg
      >({
        query: (queryArg) => ({
          url: `/daily-congressional-record`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["daily-congressional-record"],
      }),
      getDailyCongressionalRecordsByVolumeNumber: build.query<
        GetDailyCongressionalRecordsByVolumeNumberApiResponse,
        GetDailyCongressionalRecordsByVolumeNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/daily-congressional-record/${queryArg.volumeNumber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["daily-congressional-record"],
      }),
      getDailyCongressionalRecordIssue: build.query<
        GetDailyCongressionalRecordIssueApiResponse,
        GetDailyCongressionalRecordIssueApiArg
      >({
        query: (queryArg) => ({
          url: `/daily-congressional-record/${queryArg.volumeNumber}/${queryArg.issueNumber}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["daily-congressional-record"],
      }),
      getDailyCongressionalRecordIssueArticles: build.query<
        GetDailyCongressionalRecordIssueArticlesApiResponse,
        GetDailyCongressionalRecordIssueArticlesApiArg
      >({
        query: (queryArg) => ({
          url: `/daily-congressional-record/${queryArg.volumeNumber}/${queryArg.issueNumber}/articles`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["daily-congressional-record"],
      }),
      getBoundCongressionalRecords: build.query<
        GetBoundCongressionalRecordsApiResponse,
        GetBoundCongressionalRecordsApiArg
      >({
        query: (queryArg) => ({
          url: `/bound-congressional-record`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bound-congressional-record"],
      }),
      getBoundCongressionalRecordsByYear: build.query<
        GetBoundCongressionalRecordsByYearApiResponse,
        GetBoundCongressionalRecordsByYearApiArg
      >({
        query: (queryArg) => ({
          url: `/bound-congressional-record/${queryArg.year}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bound-congressional-record"],
      }),
      getBoundCongressionalRecordsByYearAndMonth: build.query<
        GetBoundCongressionalRecordsByYearAndMonthApiResponse,
        GetBoundCongressionalRecordsByYearAndMonthApiArg
      >({
        query: (queryArg) => ({
          url: `/bound-congressional-record/${queryArg.year}/${queryArg.month}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bound-congressional-record"],
      }),
      getBoundCongressionalRecordsByYearMonthAndDay: build.query<
        GetBoundCongressionalRecordsByYearMonthAndDayApiResponse,
        GetBoundCongressionalRecordsByYearMonthAndDayApiArg
      >({
        query: (queryArg) => ({
          url: `/bound-congressional-record/${queryArg.year}/${queryArg.month}/${queryArg.day}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["bound-congressional-record"],
      }),
      getHouseCommunications: build.query<
        GetHouseCommunicationsApiResponse,
        GetHouseCommunicationsApiArg
      >({
        query: (queryArg) => ({
          url: `/house-communication`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-communication"],
      }),
      getHouseCommunicationsByCongress: build.query<
        GetHouseCommunicationsByCongressApiResponse,
        GetHouseCommunicationsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/house-communication/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-communication"],
      }),
      getHouseCommunicationsByCongressAndType: build.query<
        GetHouseCommunicationsByCongressAndTypeApiResponse,
        GetHouseCommunicationsByCongressAndTypeApiArg
      >({
        query: (queryArg) => ({
          url: `/house-communication/${queryArg.congress}/${queryArg.communicationType}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-communication"],
      }),
      getHouseCommunicationsByCongressTypeAndNumber: build.query<
        GetHouseCommunicationsByCongressTypeAndNumberApiResponse,
        GetHouseCommunicationsByCongressTypeAndNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/house-communication/${queryArg.congress}/${queryArg.communicationType}/${queryArg.communicationNumber}`,
        }),
        providesTags: ["house-communication"],
      }),
      getHouseRequirements: build.query<
        GetHouseRequirementsApiResponse,
        GetHouseRequirementsApiArg
      >({
        query: (queryArg) => ({
          url: `/house-requirement`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-requirement"],
      }),
      getHouseRequirementByNumber: build.query<
        GetHouseRequirementByNumberApiResponse,
        GetHouseRequirementByNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/house-requirement/${queryArg.requirementNumber}`,
        }),
        providesTags: ["house-requirement"],
      }),
      getHouseRequirementMatchingCommunications: build.query<
        GetHouseRequirementMatchingCommunicationsApiResponse,
        GetHouseRequirementMatchingCommunicationsApiArg
      >({
        query: (queryArg) => ({
          url: `/house-requirement/${queryArg.requirementNumber}/matching-communications`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["house-requirement"],
      }),
      getSenateCommunications: build.query<
        GetSenateCommunicationsApiResponse,
        GetSenateCommunicationsApiArg
      >({
        query: (queryArg) => ({
          url: `/senate-communication`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["senate-communication"],
      }),
      getSenateCommunicationsByCongress: build.query<
        GetSenateCommunicationsByCongressApiResponse,
        GetSenateCommunicationsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/senate-communication/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["senate-communication"],
      }),
      getSenateCommunicationsByCongressAndType: build.query<
        GetSenateCommunicationsByCongressAndTypeApiResponse,
        GetSenateCommunicationsByCongressAndTypeApiArg
      >({
        query: (queryArg) => ({
          url: `/senate-communication/${queryArg.congress}/${queryArg.communicationType}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["senate-communication"],
      }),
      getSenateCommunicationByCongressTypeAndNumber: build.query<
        GetSenateCommunicationByCongressTypeAndNumberApiResponse,
        GetSenateCommunicationByCongressTypeAndNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/senate-communication/${queryArg.congress}/${queryArg.communicationType}/${queryArg.communicationNumber}`,
        }),
        providesTags: ["senate-communication"],
      }),
      getNominations: build.query<
        GetNominationsApiResponse,
        GetNominationsApiArg
      >({
        query: (queryArg) => ({
          url: `/nomination`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["nomination"],
      }),
      getNominationsByCongress: build.query<
        GetNominationsByCongressApiResponse,
        GetNominationsByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/nomination/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["nomination"],
      }),
      getNominationByCongressAndNumber: build.query<
        GetNominationByCongressAndNumberApiResponse,
        GetNominationByCongressAndNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/nomination/${queryArg.congress}/${queryArg.nominationNumber}`,
        }),
        providesTags: ["nomination"],
      }),
      getNomineesForNominationPosition: build.query<
        GetNomineesForNominationPositionApiResponse,
        GetNomineesForNominationPositionApiArg
      >({
        query: (queryArg) => ({
          url: `/nomination/${queryArg.congress}/${queryArg.nominationNumber}/${queryArg.ordinal}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["nomination"],
      }),
      getNominationActions: build.query<
        GetNominationActionsApiResponse,
        GetNominationActionsApiArg
      >({
        query: (queryArg) => ({
          url: `/nomination/${queryArg.congress}/${queryArg.nominationNumber}/actions`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["nomination"],
      }),
      getNominationCommittees: build.query<
        GetNominationCommitteesApiResponse,
        GetNominationCommitteesApiArg
      >({
        query: (queryArg) => ({
          url: `/nomination/${queryArg.congress}/${queryArg.nominationNumber}/committees`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["nomination"],
      }),
      getNominationHearings: build.query<
        GetNominationHearingsApiResponse,
        GetNominationHearingsApiArg
      >({
        query: (queryArg) => ({
          url: `/nomination/${queryArg.congress}/${queryArg.nominationNumber}/hearings`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["nomination"],
      }),
      getCrsReports: build.query<GetCrsReportsApiResponse, GetCrsReportsApiArg>(
        {
          query: (queryArg) => ({
            url: `/crsreport`,
            params: {
              offset: queryArg.offset,
              limit: queryArg.limit,
              fromDateTime: queryArg.fromDateTime,
              toDateTime: queryArg.toDateTime,
            },
          }),
          providesTags: ["crsreport"],
        },
      ),
      getCrsReportByNumber: build.query<
        GetCrsReportByNumberApiResponse,
        GetCrsReportByNumberApiArg
      >({
        query: (queryArg) => ({ url: `/crsreport/${queryArg.reportNumber}` }),
        providesTags: ["crsreport"],
      }),
      getTreaties: build.query<GetTreatiesApiResponse, GetTreatiesApiArg>({
        query: (queryArg) => ({
          url: `/treaty`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["treaty"],
      }),
      getTreatiesByCongress: build.query<
        GetTreatiesByCongressApiResponse,
        GetTreatiesByCongressApiArg
      >({
        query: (queryArg) => ({
          url: `/treaty/${queryArg.congress}`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
            fromDateTime: queryArg.fromDateTime,
            toDateTime: queryArg.toDateTime,
          },
        }),
        providesTags: ["treaty"],
      }),
      getTreatyByCongressAndNumber: build.query<
        GetTreatyByCongressAndNumberApiResponse,
        GetTreatyByCongressAndNumberApiArg
      >({
        query: (queryArg) => ({
          url: `/treaty/${queryArg.congress}/${queryArg.treatyNumber}`,
        }),
        providesTags: ["treaty"],
      }),
      getTreatyPartition: build.query<
        GetTreatyPartitionApiResponse,
        GetTreatyPartitionApiArg
      >({
        query: (queryArg) => ({
          url: `/treaty/${queryArg.congress}/${queryArg.treatyNumber}/${queryArg.treatySuffix}`,
        }),
        providesTags: ["treaty"],
      }),
      getTreatyActions: build.query<
        GetTreatyActionsApiResponse,
        GetTreatyActionsApiArg
      >({
        query: (queryArg) => ({
          url: `/treaty/${queryArg.congress}/${queryArg.treatyNumber}/actions`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["treaty"],
      }),
      getTreatyPartitionActions: build.query<
        GetTreatyPartitionActionsApiResponse,
        GetTreatyPartitionActionsApiArg
      >({
        query: (queryArg) => ({
          url: `/treaty/${queryArg.congress}/${queryArg.treatyNumber}/${queryArg.treatySuffix}/actions`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["treaty"],
      }),
      getTreatyCommittees: build.query<
        GetTreatyCommitteesApiResponse,
        GetTreatyCommitteesApiArg
      >({
        query: (queryArg) => ({
          url: `/treaty/${queryArg.congress}/${queryArg.treatyNumber}/committees`,
          params: {
            offset: queryArg.offset,
            limit: queryArg.limit,
          },
        }),
        providesTags: ["treaty"],
      }),
    }),
    overrideExisting: false,
  });
export { injectedRtkApi as congressApi };
export type GetBillsApiResponse =
  /** status 200 Successful operation */ GetBillsResponse;
export type GetBillsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
  /** Sort by update date in Congress.gov: "updateDate asc" or "updateDate desc". */
  sort?: "updateDate asc" | "updateDate desc";
};
export type GetBillsByCongressApiResponse =
  /** status 200 Successful operation */ GetBillsByCongressResponse;
export type GetBillsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
  /** Sort by update date in Congress.gov: "updateDate asc" or "updateDate desc". */
  sort?: "updateDate asc" | "updateDate desc";
};
export type GetBillsByCongressAndBillTypeApiResponse =
  /** status 200 Successful operation */ GetBillsByCongressAndBillTypeResponse;
export type GetBillsByCongressAndBillTypeApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
  /** Sort by update date in Congress.gov: "updateDate asc" or "updateDate desc". */
  sort?: "updateDate asc" | "updateDate desc";
};
export type GetBillApiResponse =
  /** status 200 Successful operation */ GetBillResponse;
export type GetBillApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetBillActionsApiResponse =
  /** status 200 Successful operation */ GetBillActionsResponse;
export type GetBillActionsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetBillAmendmentsApiResponse =
  /** status 200 Successful operation */ GetBillAmendmentsResponse;
export type GetBillAmendmentsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetBillCommitteesApiResponse =
  /** status 200 Successful operation */ GetBillCommitteesResponse;
export type GetBillCommitteesApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetBillCosponsorsApiResponse =
  /** status 200 Successful operation */ GetBillCosponsorsResponse;
export type GetBillCosponsorsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
  /** Sort by update date in Congress.gov. Value can be updateDate+asc or updateDate+desc. */
  sort?: string;
};
export type GetBillRelatedBillsApiResponse =
  /** status 200 Successful operation */ GetBillRelatedBillsResponse;
export type GetBillRelatedBillsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetBillSubjectsApiResponse =
  /** status 200 Successful operation */ GetBillSubjectsResponse;
export type GetBillSubjectsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetBillSummariesApiResponse =
  /** status 200 Successful operation */ GetBillSummariesResponse;
export type GetBillSummariesApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetBillTextsApiResponse =
  /** status 200 Successful operation */ GetBillTextsResponse;
export type GetBillTextsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetBillTitlesApiResponse =
  /** status 200 Successful operation */ GetBillTitlesResponse;
export type GetBillTitlesApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The bill's assigned number. For example, the value can be 3076. */
  billNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetLawsByCongressApiResponse =
  /** status 200 Successful operation */ GetLawsByCongressResponse;
export type GetLawsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** Sort by update date in Congress.gov: "updateDate asc" or "updateDate desc". */
  sort?: "updateDate asc" | "updateDate desc";
};
export type GetLawsByCongressAndLawTypeApiResponse =
  /** status 200 Successful operation */ GetLawsByCongressAndLawTypeResponse;
export type GetLawsByCongressAndLawTypeApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The law type. Values are either 'pub' or 'priv.' */
  lawType: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** Sort by update date in Congress.gov: "updateDate asc" or "updateDate desc". */
  sort?: "updateDate asc" | "updateDate desc";
};
export type GetLawApiResponse =
  /** status 200 Successful operation */ GetLawResponse;
export type GetLawApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The law type. Values are either 'pub' or 'priv.' */
  lawType: string;
  /** The law number */
  lawNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetAmendmentsApiResponse =
  /** status 200 Successful operation */ GetAmendmentsResponse;
export type GetAmendmentsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetAmendmentsByCongressApiResponse =
  /** status 200 Successful operation */ GetAmendmentsByCongressResponse;
export type GetAmendmentsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetAmendmentsByCongressAndTypeApiResponse =
  /** status 200 Successful operation */ GetAmendmentsByCongressAndTypeResponse;
export type GetAmendmentsByCongressAndTypeApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of amendment. Value can be hamdt, samdt, or suamdt. */
  amendmentType: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetAmendmentApiResponse =
  /** status 200 Successful operation */ GetAmendmentResponse;
export type GetAmendmentApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of amendment. Value can be hamdt, samdt, or suamdt. */
  amendmentType: string;
  /** The amendment's assigned number. For example, the value can be 2137. */
  amendmentNumber: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetAmendmentActionsApiResponse =
  /** status 200 Successful operation */ GetAmendmentActionsResponse;
export type GetAmendmentActionsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of amendment. Value can be hamdt, samdt, or suamdt. */
  amendmentType: string;
  /** The amendment's assigned number. For example, the value can be 2137. */
  amendmentNumber: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetAmendmentCosponsorsApiResponse =
  /** status 200 Successful operation */ GetAmendmentCosponsorsResponse;
export type GetAmendmentCosponsorsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of amendment. Value can be hamdt, samdt, or suamdt. */
  amendmentType: string;
  /** The amendment's assigned number. For example, the value can be 2137. */
  amendmentNumber: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetAmendmentAmendmentsApiResponse =
  /** status 200 Successful operation */ GetAmendmentAmendmentsResponse;
export type GetAmendmentAmendmentsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of amendment. Value can be hamdt, samdt, or suamdt. */
  amendmentType: string;
  /** The amendment's assigned number. For example, the value can be 2137. */
  amendmentNumber: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GeAmendmentTextsApiResponse =
  /** status 200 Successful operation */ GeAmendmentTextsResponse;
export type GeAmendmentTextsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of amendment. Value can be hamdt, samdt, or suamdt. */
  amendmentType: string;
  /** The amendment's assigned number. For example, the value can be 2137. */
  amendmentNumber: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetSummariesApiResponse =
  /** status 200 Successful operation */ GetSummariesResponse;
export type GetSummariesApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
  /** Sort by update date in Congress.gov. Value can be updateDate+asc or updateDate+desc. */
  sort?: string;
};
export type GetSummariesByCongressApiResponse =
  /** status 200 Successful operation */ GetSummariesByCongressResponse;
export type GetSummariesByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
  /** Sort by update date in Congress.gov. Value can be updateDate+asc or updateDate+desc. */
  sort?: string;
};
export type GetSummariesByCongressAndBillTypeApiResponse =
  /** status 200 Successful operation */ GetSummariesByCongressAndBillTypeResponse;
export type GetSummariesByCongressAndBillTypeApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of bill. Value can be hr, s, hjres, sjres, hconres, sconres, hres, or sres. */
  billType:
    "hr" | "s" | "hjres" | "sjres" | "hconres" | "sconres" | "hres" | "sres";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
  /** Sort by update date in Congress.gov. Value can be updateDate+asc or updateDate+desc. */
  sort?: string;
};
export type GetCongressesApiResponse =
  /** status 200 Successful operation */ GetCongressesResponse;
export type GetCongressesApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCongressByNumberApiResponse =
  /** status 200 Successful operation */ GetCongressByNumberResponse;
export type GetCongressByNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCurrentCongressApiResponse =
  /** status 200 Successful operation */ GetCurrentCongressResponse;
export type GetCurrentCongressApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetMembersApiResponse =
  /** status 200 Successful operation */ GetMembersResponse;
export type GetMembersApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
  /** The status of the member. Use true or false */
  currentMember?: boolean;
};
export type GetMemberByBioguideIdApiResponse =
  /** status 200 Successful operation */ GetMemberByBioguideIdResponse;
export type GetMemberByBioguideIdApiArg = {
  /** The bioguide identifier for the congressional member. For example, the value can be L000174. */
  bioguideId: string;
};
export type GetMemberSponsoredLegislationApiResponse =
  /** status 200 Successful operation */ GetMemberSponsoredLegislationResponse;
export type GetMemberSponsoredLegislationApiArg = {
  /** The bioguide identifier for the congressional member. For example, the value can be L000174. */
  bioguideId: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetMemberCosponsoredLegislationApiResponse =
  /** status 200 Successful operation */ GetMemberCosponsoredLegislationResponse;
export type GetMemberCosponsoredLegislationApiArg = {
  /** The bioguide identifier for the congressional member. For example, the value can be L000174. */
  bioguideId: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetMembersByCongressNumberApiResponse =
  /** status 200 Successful operation */ GetMembersByCongressNumberResponse;
export type GetMembersByCongressNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The status of the member. Use true or false */
  currentMember?: boolean;
};
export type GetMembersByStateCodeApiResponse =
  /** status 200 Successful operation */ GetMembersByStateCodeResponse;
export type GetMembersByStateCodeApiArg = {
  /** The two letter identifier for the state the member represents. For example, the value can be MI for Michigan. */
  stateCode: string;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The status of the member. Use true or false */
  currentMember?: boolean;
};
export type GetMembersByStateAndDistrictApiResponse =
  /** status 200 Successful operation */ GetMembersByStateAndDistrictResponse;
export type GetMembersByStateAndDistrictApiArg = {
  /** The two letter identifier for the state the member represents. For example, the value can be MI for Michigan. */
  stateCode: string;
  /** The district number for the district the member represents. For example, the value can be 10. */
  district: number;
  /** The status of the member. Use true or false */
  currentMember?: boolean;
};
export type GetMembersByCongressStateAndDistrictApiResponse =
  /** status 200 Successful operation */ GetMembersByCongressStateAndDistrictResponse;
export type GetMembersByCongressStateAndDistrictApiArg = {
  /** The two letter identifier for the state the member represents. For example, the value can be MI for Michigan. */
  stateCode: string;
  /** The district number for the district the member represents. For example, the value can be 10. */
  district: number;
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The status of the member. Use true or false */
  currentMember?: boolean;
};
export type GetHouseVotesApiResponse =
  /** status 200 Successful operation */ GetHouseVotesResponse;
export type GetHouseVotesApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHouseVotesByCongressApiResponse =
  /** status 200 Successful operation */ GetHouseVotesByCongressResponse;
export type GetHouseVotesByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHouseVotesByCongressAndSessionApiResponse =
  /** status 200 Successful operation */ GetHouseVotesByCongressAndSessionResponse;
export type GetHouseVotesByCongressAndSessionApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The session number. The value can be 1 or 2. */
  session: 1 | 2;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHouseVoteByCongressSessionAndVoteNumberApiResponse =
  /** status 200 Successful operation */ GetHouseVoteByCongressSessionAndVoteNumberResponse;
export type GetHouseVoteByCongressSessionAndVoteNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The session number. The value can be 1 or 2. */
  session: 1 | 2;
  /** The assigned roll call vote number. For example, 17. */
  voteNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHouseVoteMemberVotesApiResponse =
  /** status 200 Successful operation */ GetHouseVoteMemberVotesResponse;
export type GetHouseVoteMemberVotesApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The session number. The value can be 1 or 2. */
  session: 1 | 2;
  /** The assigned roll call vote number. For example, 17. */
  voteNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCommitteesApiResponse =
  /** status 200 Successful operation */ GetCommitteesResponse;
export type GetCommitteesApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteesByChamberApiResponse =
  /** status 200 Successful operation */ GetCommitteesByChamberResponse;
export type GetCommitteesByChamberApiArg = {
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteesByCongressApiResponse =
  /** status 200 Successful operation */ GetCommitteesByCongressResponse;
export type GetCommitteesByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteesByCongressAndChamberApiResponse =
  /** status 200 Successful operation */ GetCommitteesByCongressAndChamberResponse;
export type GetCommitteesByCongressAndChamberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeByChamberAndCodeApiResponse =
  /** status 200 Successful operation */ GetCommitteeByChamberAndCodeResponse;
export type GetCommitteeByChamberAndCodeApiArg = {
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The committee code. For example, the value can be hspw00. */
  committeeCode: string;
};
export type GetCommitteeByCongressChamberAndCodeApiResponse =
  /** status 200 Successful operation */ GetCommitteeByCongressChamberAndCodeResponse;
export type GetCommitteeByCongressChamberAndCodeApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The committee code. For example, the value can be hspw00. */
  committeeCode: string;
};
export type GetCommitteeBillsApiResponse =
  /** status 200 Successful operation */ GetCommitteeBillsResponse;
export type GetCommitteeBillsApiArg = {
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The committee code. For example, the value can be hspw00. */
  committeeCode: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeReportsByCommitteeApiResponse =
  /** status 200 Successful operation */ GetCommitteeReportsByCommitteeResponse;
export type GetCommitteeReportsByCommitteeApiArg = {
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The committee code. For example, the value can be hspw00. */
  committeeCode: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeNominationsApiResponse =
  /** status 200 Successful operation */ GetCommitteeNominationsResponse;
export type GetCommitteeNominationsApiArg = {
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The committee code. For example, the value can be hspw00. */
  committeeCode: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCommitteeHouseCommunicationsApiResponse =
  /** status 200 Successful operation */ GetCommitteeHouseCommunicationsResponse;
export type GetCommitteeHouseCommunicationsApiArg = {
  /** The chamber name. Value can be house. */
  chamber: string;
  /** The committee code. For example, the value can be hspw00. */
  committeeCode: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCommitteeSenateCommunicationsApiResponse =
  /** status 200 Successful operation */ GetCommitteeSenateCommunicationsResponse;
export type GetCommitteeSenateCommunicationsApiArg = {
  /** The chamber name. Value can be senate. */
  chamber: string;
  /** The committee code. For example, the value can be hspw00. */
  committeeCode: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCommitteeReportsApiResponse =
  /** status 200 Successful operation */ GetCommitteeReportsResponse;
export type GetCommitteeReportsApiArg = {
  /** Flag to indicate conference reports. Value can be true or false. */
  conference?: boolean;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeReportByCongressApiResponse =
  /** status 200 Successful operation */ GetCommitteeReportByCongressResponse;
export type GetCommitteeReportByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** Flag to indicate conference reports. Value can be true or false. */
  conference?: boolean;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeReportsByCongressAndTypeApiResponse =
  /** status 200 Successful operation */ GetCommitteeReportsByCongressAndTypeResponse;
export type GetCommitteeReportsByCongressAndTypeApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of committee report. Value can be hrpt, srpt, or erpt. */
  reportType: "hrpt" | "srpt" | "erpt";
  /** Flag to indicate conference reports. Value can be true or false. */
  conference?: boolean;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeReportByCongressTypeAndNumberApiResponse =
  /** status 200 Successful operation */ GetCommitteeReportByCongressTypeAndNumberResponse;
export type GetCommitteeReportByCongressTypeAndNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of committee report. Value can be hrpt, srpt, or erpt. */
  reportType: "hrpt" | "srpt" | "erpt";
  /** The committee report's assigned number. For example, the value can be 617. */
  reportNumber: number;
};
export type GetCommitteeReportTextApiResponse =
  /** status 200 Successful operation */ GetCommitteeReportTextResponse;
export type GetCommitteeReportTextApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of committee report. Value can be hrpt, srpt, or erpt. */
  reportType: "hrpt" | "srpt" | "erpt";
  /** The committee report's assigned number. For example, the value can be 617. */
  reportNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCommitteePrintsApiResponse =
  /** status 200 Successful operation */ GetCommitteePrintsResponse;
export type GetCommitteePrintsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteePrintsByCongressApiResponse =
  /** status 200 Successful operation */ GetCommitteePrintsByCongressResponse;
export type GetCommitteePrintsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteePrintsByCongressAndChamberApiResponse =
  /** status 200 Successful operation */ GetCommitteePrintsByCongressAndChamberResponse;
export type GetCommitteePrintsByCongressAndChamberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteePrintByCongressChamberAndJacketNumberApiResponse =
  /** status 200 Successful operation */ GetCommitteePrintByCongressChamberAndJacketNumberResponse;
export type GetCommitteePrintByCongressChamberAndJacketNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The jacket number for the print. For example, the value can be 48144. */
  jacketNumber: number;
};
export type GetCommitteePrintTextApiResponse =
  /** status 200 Successful operation */ GetCommitteePrintTextResponse;
export type GetCommitteePrintTextApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The jacket number for the print. For example, the value can be 48144. */
  jacketNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCommitteeMeetingsApiResponse =
  /** status 200 Successful operation */ GetCommitteeMeetingsResponse;
export type GetCommitteeMeetingsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeMeetingsByCongressApiResponse =
  /** status 200 Successful operation */ GetCommitteeMeetingsByCongressResponse;
export type GetCommitteeMeetingsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeMeetingsByCongressAndChamberApiResponse =
  /** status 200 Successful operation */ GetCommitteeMeetingsByCongressAndChamberResponse;
export type GetCommitteeMeetingsByCongressAndChamberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCommitteeMeetingByCongressChamberAndEventIdApiResponse =
  /** status 200 Successful operation */ GetCommitteeMeetingByCongressChamberAndEventIdResponse;
export type GetCommitteeMeetingByCongressChamberAndEventIdApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The event identifier. For example, the value can be 115538. */
  eventId: string;
};
export type GetHearingsApiResponse =
  /** status 200 Successful operation */ GetHearingsResponse;
export type GetHearingsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHearingsByCongressApiResponse =
  /** status 200 Successful operation */ GetHearingsByCongressResponse;
export type GetHearingsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHearingsByCongressAndChamberApiResponse =
  /** status 200 Successful operation */ GetHearingsByCongressAndChamberResponse;
export type GetHearingsByCongressAndChamberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHearingByCongressChamberAndJacketNumberApiResponse =
  /** status 200 Successful operation */ GetHearingByCongressChamberAndJacketNumberResponse;
export type GetHearingByCongressChamberAndJacketNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The chamber name. Value can be house, senate, or joint. */
  chamber: "house" | "senate" | "joint";
  /** The jacket number for the print. For example, the value can be 48144. */
  jacketNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCongressionalRecordsApiResponse =
  /** status 200 Successful operation */ GetCongressionalRecordsResponse;
export type GetCongressionalRecordsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The year the issue was published. For example, the value can be 2022. */
  y?: number;
  /** The month the issue was published. For example, the value can be 6. */
  m?: number;
  /** The day the issue was published. For example, the value can be 28. */
  d?: number;
};
export type GetDailyCongressionalRecordsApiResponse =
  /** status 200 Successful operation */ GetDailyCongressionalRecordsResponse;
export type GetDailyCongressionalRecordsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetDailyCongressionalRecordsByVolumeNumberApiResponse =
  /** status 200 Successful operation */ GetDailyCongressionalRecordsByVolumeNumberResponse;
export type GetDailyCongressionalRecordsByVolumeNumberApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The specified volume of the daily Congressional record, for example 166. */
  volumeNumber: number;
};
export type GetDailyCongressionalRecordIssueApiResponse =
  /** status 200 Successful operation */ GetDailyCongressionalRecordIssueResponse;
export type GetDailyCongressionalRecordIssueApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The specified volume of the daily Congressional record, for example 166. */
  volumeNumber: number;
  /** The specified issue of the daily Congressional record, for example 153. */
  issueNumber: number;
};
export type GetDailyCongressionalRecordIssueArticlesApiResponse =
  /** status 200 Successful operation */ GetDailyCongressionalRecordIssueArticlesResponse;
export type GetDailyCongressionalRecordIssueArticlesApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The specified volume of the daily Congressional record, for example 166. */
  volumeNumber: number;
  /** The specified issue of the daily Congressional record, for example 153. */
  issueNumber: number;
};
export type GetBoundCongressionalRecordsApiResponse =
  /** status 200 Successful operation */ GetBoundCongressionalRecordsResponse;
export type GetBoundCongressionalRecordsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetBoundCongressionalRecordsByYearApiResponse =
  /** status 200 Successful operation */ GetBoundCongressionalRecordsByYearResponse;
export type GetBoundCongressionalRecordsByYearApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The specified year of the bound Congressional record, for example 1990. */
  year: number;
};
export type GetBoundCongressionalRecordsByYearAndMonthApiResponse =
  /** status 200 Successful operation */ GetBoundCongressionalRecordsByYearAndMonthResponse;
export type GetBoundCongressionalRecordsByYearAndMonthApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The specified year of the bound Congressional record, for example 1990. */
  year: number;
  /** The specified month of the bound Congressional record, for example 4 for April. */
  month: number;
};
export type GetBoundCongressionalRecordsByYearMonthAndDayApiResponse =
  /** status 200 Successful operation */ GetBoundCongressionalRecordsByYearMonthAndDayResponse;
export type GetBoundCongressionalRecordsByYearMonthAndDayApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The specified year of the bound Congressional record, for example 1990. */
  year: number;
  /** The specified month of the bound Congressional record, for example 4 for April. */
  month: number;
  /** The specified day of the bound Congressional record, for example 18. */
  day: number;
};
export type GetHouseCommunicationsApiResponse =
  /** status 200 Successful operation */ GetHouseCommunicationsResponse;
export type GetHouseCommunicationsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHouseCommunicationsByCongressApiResponse =
  /** status 200 Successful operation */ GetHouseCommunicationsByCongressResponse;
export type GetHouseCommunicationsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHouseCommunicationsByCongressAndTypeApiResponse =
  /** status 200 Successful operation */ GetHouseCommunicationsByCongressAndTypeResponse;
export type GetHouseCommunicationsByCongressAndTypeApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of communication. Value can be ec, ml, pm, or pt. */
  communicationType: "ec" | "ml" | "pm" | "pt";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHouseCommunicationsByCongressTypeAndNumberApiResponse =
  /** status 200 Successful operation */ GetHouseCommunicationsByCongressTypeAndNumberResponse;
export type GetHouseCommunicationsByCongressTypeAndNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of communication. Value can be ec, ml, pm, or pt. */
  communicationType: "ec" | "ml" | "pm" | "pt";
  /** The communication's assigned number. For example, the value can be 3324. */
  communicationNumber: number;
};
export type GetHouseRequirementsApiResponse =
  /** status 200 Successful operation */ GetHouseRequirementsResponse;
export type GetHouseRequirementsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetHouseRequirementByNumberApiResponse =
  /** status 200 Successful operation */ GetHouseRequirementByNumberResponse;
export type GetHouseRequirementByNumberApiArg = {
  /** The requirement's assigned number. For example, the value can be 8070. */
  requirementNumber: number;
};
export type GetHouseRequirementMatchingCommunicationsApiResponse =
  /** status 200 Successful operation */ GetHouseRequirementMatchingCommunicationsResponse;
export type GetHouseRequirementMatchingCommunicationsApiArg = {
  /** The requirement's assigned number. For example, the value can be 8070. */
  requirementNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetSenateCommunicationsApiResponse =
  /** status 200 Successful operation */ GetSenateCommunicationsResponse;
export type GetSenateCommunicationsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetSenateCommunicationsByCongressApiResponse =
  /** status 200 Successful operation */ GetSenateCommunicationsByCongressResponse;
export type GetSenateCommunicationsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetSenateCommunicationsByCongressAndTypeApiResponse =
  /** status 200 Successful operation */ GetSenateCommunicationsByCongressAndTypeResponse;
export type GetSenateCommunicationsByCongressAndTypeApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of communication. Value can be ec, pm, or pom. */
  communicationType: "ec" | "pm" | "pom";
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetSenateCommunicationByCongressTypeAndNumberApiResponse =
  /** status 200 Successful operation */ GetSenateCommunicationByCongressTypeAndNumberResponse;
export type GetSenateCommunicationByCongressTypeAndNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The type of communication. Value can be ec, pm, or pom. */
  communicationType: "ec" | "pm" | "pom";
  /** The communication's assigned number. For example, the value can be 3324. */
  communicationNumber: number;
};
export type GetNominationsApiResponse =
  /** status 200 Successful operation */ GetNominationsResponse;
export type GetNominationsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetNominationsByCongressApiResponse =
  /** status 200 Successful operation */ GetNominationsByCongressResponse;
export type GetNominationsByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetNominationByCongressAndNumberApiResponse =
  /** status 200 Successful operation */ GetNominationByCongressAndNumberResponse;
export type GetNominationByCongressAndNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The nomination's assigned number. For example, the value can be 389. */
  nominationNumber: string;
};
export type GetNomineesForNominationPositionApiResponse =
  /** status 200 Successful operation */ GetNomineesForNominationPositionResponse;
export type GetNomineesForNominationPositionApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The nomination's assigned number. For example, the value can be 389. */
  nominationNumber: string;
  /** The ordinal number. For example, the value can be 1 */
  ordinal: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetNominationActionsApiResponse =
  /** status 200 Successful operation */ GetNominationActionsResponse;
export type GetNominationActionsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The nomination's assigned number. For example, the value can be 389. */
  nominationNumber: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetNominationCommitteesApiResponse =
  /** status 200 Successful operation */ GetNominationCommitteesResponse;
export type GetNominationCommitteesApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The nomination's assigned number. For example, the value can be 389. */
  nominationNumber: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetNominationHearingsApiResponse =
  /** status 200 Successful operation */ GetNominationHearingsResponse;
export type GetNominationHearingsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The nomination's assigned number. For example, the value can be 389. */
  nominationNumber: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetCrsReportsApiResponse =
  /** status 200 Successful operation */ GetCrsReportsResponse;
export type GetCrsReportsApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetCrsReportByNumberApiResponse =
  /** status 200 Successful operation */ GetCrsReportByNumberResponse;
export type GetCrsReportByNumberApiArg = {
  /** The number or ID of the report. For example, R47175. */
  reportNumber: string;
};
export type GetTreatiesApiResponse =
  /** status 200 Successful operation */ GetTreatiesResponse;
export type GetTreatiesApiArg = {
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetTreatiesByCongressApiResponse =
  /** status 200 Successful operation */ GetTreatiesByCongressResponse;
export type GetTreatiesByCongressApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
  /** The starting timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  fromDateTime?: string;
  /** The ending timestamp to filter by update date. Use format: YYYY-MM-DDT00:00:00Z. */
  toDateTime?: string;
};
export type GetTreatyByCongressAndNumberApiResponse =
  /** status 200 Successful operation */ GetTreatyByCongressAndNumberResponse;
export type GetTreatyByCongressAndNumberApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The treaty's assigned number. For example, the value can be 13. */
  treatyNumber: number;
};
export type GetTreatyPartitionApiResponse =
  /** status 200 Successful operation */ GetTreatyPartitionResponse;
export type GetTreatyPartitionApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The treaty's assigned number. For example, the value can be 13. */
  treatyNumber: number;
  /** The treaty's partition letter value. For example, the value can be A. */
  treatySuffix: string;
};
export type GetTreatyActionsApiResponse =
  /** status 200 Successful operation */ GetTreatyActionsResponse;
export type GetTreatyActionsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The treaty's assigned number. For example, the value can be 13. */
  treatyNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetTreatyPartitionActionsApiResponse =
  /** status 200 Successful operation */ GetTreatyPartitionActionsResponse;
export type GetTreatyPartitionActionsApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The treaty's assigned number. For example, the value can be 13. */
  treatyNumber: number;
  /** The treaty's partition letter value. For example, the value can be A. */
  treatySuffix: string;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type GetTreatyCommitteesApiResponse =
  /** status 200 Successful operation */ GetTreatyCommitteesResponse;
export type GetTreatyCommitteesApiArg = {
  /** The congress number. For example, can be 117. */
  congress: number;
  /** The treaty's assigned number. For example, the value can be 13. */
  treatyNumber: number;
  /** The starting record returned. 0 is the first record. */
  offset?: number;
  /** The number of records returned. The maximum limit is 250. */
  limit?: number;
};
export type Bill = {
  congress?: number;
  introducedDate?: string;
  latestAction?: {
    actionDate?: string;
    text?: string;
  };
  number?: string;
  originChamber?: string;
  originChamberCode?: string;
  title?: string;
  type?: string;
  updateDate?: string;
  updateDateIncludingText?: string;
  url?: string;
};
export type GetBillsResponse = {
  bills?: Bill[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetBillsByCongressResponse = {
  bills?: Bill[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetBillsByCongressAndBillTypeResponse = {
  bills?: Bill[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    billType?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type BillDetail = {
  actions?: {
    count?: number;
    url?: string;
  };
  amendments?: {
    count?: number;
    url?: string;
  };
  cboCostEstimates?: {
    description?: string;
    pubDate?: string;
    title?: string;
    url?: string;
  }[];
  committeeReports?: {
    citation?: string;
    url?: string;
  }[];
  committees?: {
    count?: number;
    url?: string;
  };
  congress?: number;
  constitutionalAuthorityStatementText?: string;
  cosponsors?: {
    count?: number;
    countIncludingWithdrawnCosponsors?: number;
    url?: string;
  };
  introducedDate?: string;
  latestAction?: {
    actionDate?: string;
    text?: string;
    actionTime?: string;
  };
  laws?: {
    number?: string;
    type?: string;
  }[];
  legislationUrl?: string;
  number?: string;
  originChamber?: string;
  originChamberCode?: string;
  policyArea?: {
    name?: string;
  };
  relatedBills?: {
    count?: number;
    url?: string;
  };
  sponsors?: {
    bioguideId?: string;
    district?: number;
    firstName?: string;
    fullName?: string;
    isByRequest?: string;
    lastName?: string;
    middleName?: string;
    party?: string;
    state?: string;
    url?: string;
  }[];
  subjects?: {
    count?: number;
    url?: string;
  };
  summaries?: {
    count?: number;
    url?: string;
  };
  textVersions?: {
    count?: number;
    url?: string;
  };
  title?: string;
  titles?: {
    count?: number;
    url?: string;
  };
  type?: string;
  updateDate?: string;
  updateDateIncludingText?: string;
};
export type GetBillResponse = {
  bill?: BillDetail;
  request?: {
    billNumber?: string;
    billType?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type Actions = {
  actionDate?: string;
  committees?: {
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
  sourceSystem?: {
    name?: string;
    code?: number;
  };
  text?: string;
  type?: string;
  actionCode?: string;
  actionTime?: string;
  recordedVotes?: {
    chamber?: string;
    congress?: number;
    date?: string;
    rollNumber?: number;
    sessionNumber?: number;
    url?: string;
  }[];
  calendarNumber?: {
    calendar?: string;
    number?: string;
  };
};
export type GetBillActionsResponse = {
  actions?: Actions[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type Amendments = {
  congress?: number;
  description?: string;
  latestAction?: {
    actionDate?: string;
    actionTime?: string;
    text?: string;
  };
  number?: string;
  purpose?: string;
  type?: string;
  updateDate?: string;
  url?: string;
};
export type GetBillAmendmentsResponse = {
  amendments?: Amendments[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type Committee = {
  activities?: {
    date?: string;
    name?: string;
  }[];
  chamber?: string;
  name?: string;
  systemCode?: string;
  type?: string;
  url?: string;
  subcommittees?: {
    activities?: {
      date?: string;
      name?: string;
    }[];
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
};
export type GetBillCommitteesResponse = {
  committees?: Committee[];
  pagination?: {
    count?: number;
  };
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type CoSponsor = {
  sponsorshipWithdrawnDate?: string;
  bioguideId?: string;
  district?: number;
  firstName?: string;
  fullName?: string;
  isOriginalCosponsor?: boolean;
  lastName?: string;
  middleName?: string;
  party?: string;
  sponsorshipDate?: string;
  state?: string;
  url?: string;
  bioguidId?: string;
};
export type GetBillCosponsorsResponse = {
  cosponsors?: CoSponsor[];
  pagination?: {
    count?: number;
    countIncludingWithdrawnCosponsors?: number;
  };
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type RelatedBills = {
  congress?: number;
  latestAction?: {
    actionDate?: string;
    text?: string;
    actionTime?: string;
  };
  number?: number;
  relationshipDetails?: {
    identifiedBy?: string;
    type?: string;
  }[];
  title?: string;
  type?: string;
  url?: string;
  lastestAction?: {
    actionDate?: string;
    text?: string;
  };
};
export type GetBillRelatedBillsResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  relatedBills?: RelatedBills[];
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type Subjects = {
  legislativeSubjects?: {
    name?: string;
    updateDate?: string;
  }[];
  policyArea?: {
    name?: string;
    updateDate?: string;
  };
};
export type GetBillSubjectsResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
  subjects?: Subjects;
};
export type BillSummaries = {
  actionDate?: string;
  actionDesc?: string;
  text?: string;
  updateDate?: string;
  versionCode?: string;
};
export type GetBillSummariesResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
  summaries?: BillSummaries[];
};
export type Text = {
  date?: string | null;
  formats?: {
    type?: string;
    url?: string;
  }[];
  type?: string;
};
export type GetBillTextsResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
  textVersions?: Text[];
};
export type Titles = {
  billTextVersionCode?: string;
  billTextVersionName?: string;
  chamberCode?: string;
  chamberName?: string;
  title?: string;
  titleType?: string;
  titleTypeCode?: number;
  updateDate?: string;
  sourceSystem?: {
    code?: number;
    name?: string;
  };
};
export type GetBillTitlesResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    billNumber?: string;
    billType?: string;
    billUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
  titles?: Titles[];
};
export type Law = {
  congress?: number;
  latestAction?: {
    actionDate?: string;
    text?: string;
  };
  laws?: {
    number?: string;
    type?: string;
  }[];
  number?: string;
  originChamber?: string;
  originChamberCode?: string;
  title?: string;
  type?: string;
  updateDate?: string;
  updateDateIncludingText?: string;
  url?: string;
};
export type GetLawsByCongressResponse = {
  bills?: Law[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetLawsByCongressAndLawTypeResponse = {
  bills?: Law[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type LawNumber = {
  actions?: {
    count?: number;
    url?: string;
  };
  amendments?: {
    count?: number;
    url?: string;
  };
  cboCostEstimates?: {
    description?: string;
    pubDate?: string;
    title?: string;
    url?: string;
  }[];
  committees?: {
    count?: number;
    url?: string;
  };
  congress?: number;
  cosponsors?: {
    count?: number;
    countIncludingWithdrawnCosponsors?: number;
    url?: string;
  };
  introducedDate?: string;
  latestAction?: {
    actionDate?: string;
    text?: string;
  };
  laws?: {
    number?: string;
    type?: string;
  }[];
  legislationUrl?: string;
  notes?: {
    text?: string;
    links?: {
      name?: string;
      url?: string;
    }[];
  }[];
  number?: string;
  originChamber?: string;
  originChamberCode?: string;
  policyArea?: {
    name?: string;
  };
  relatedBills?: {
    count?: number;
    url?: string;
  };
  sponsors?: {
    bioguideId?: string;
    firstName?: string;
    fullName?: string;
    isByRequest?: string;
    lastName?: string;
    party?: string;
    state?: string;
    url?: string;
    district?: number;
    middleName?: string;
  }[];
  subjects?: {
    count?: number;
    url?: string;
  };
  summaries?: {
    count?: number;
    url?: string;
  };
  textVersions?: {
    count?: number;
    url?: string;
  };
  title?: string;
  titles?: {
    count?: number;
    url?: string;
  };
  type?: string;
  updateDate?: string;
  updateDateIncludingText?: string;
  committeeReports?: {
    citation?: string;
    url?: string;
  }[];
  constitutionalAuthorityStatementText?: string;
};
export type GetLawResponse = {
  bill?: LawNumber;
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type Amendment = {
  congress?: number;
  number?: string;
  type?: string;
  updateDate?: string;
  url?: string;
  purpose?: string;
  description?: string;
  latestAction?: {
    actionDate?: string;
    actionTime?: string;
    text?: string;
  };
};
export type GetAmendmentsResponse = {
  amendments?: Amendment[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetAmendmentsByCongressResponse = {
  amendments?: Amendment[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetAmendmentsByCongressAndTypeResponse = {
  amendments?: Amendment[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    amendmentType?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type AmendmentNumber = {
  actions?: {
    count?: number;
    url?: string;
  };
  amendedBill?: {
    congress?: number;
    number?: string;
    originChamber?: string;
    originChamberCode?: string;
    title?: string;
    type?: string;
    updateDateIncludingText?: string;
    url?: string;
  };
  amendmentsToAmendment?: {
    count?: number;
    url?: string;
  };
  chamber?: string;
  congress?: number;
  cosponsors?: {
    count?: number;
    countIncludingWithdrawnCosponsors?: number;
    url?: string;
  };
  latestAction?: {
    actionDate?: string;
    links?: {
      name?: string;
      url?: string;
    }[];
    text?: string;
  };
  number?: string;
  proposedDate?: string;
  purpose?: string;
  sponsors?: {
    bioguideId?: string;
    firstName?: string;
    fullName?: string;
    lastName?: string;
    party?: string;
    state?: string;
    url?: string;
    middleName?: string;
    name?: string;
  }[];
  submittedDate?: string;
  textVersions?: {
    count?: number;
    url?: string;
  };
  type?: string;
  updateDate?: string;
  amendedAmendment?: {
    congress?: number;
    number?: string;
    originChamber?: string;
    originChamberCode?: string;
    title?: string;
    type?: string;
    updateDateIncludingText?: string;
    url?: string;
  };
  amendedTreaty?: {
    congress?: number;
    treatyNumber?: number;
    number?: number;
    url?: string;
  };
  description?: string;
};
export type GetAmendmentResponse = {
  amendment?: AmendmentNumber;
  request?: {
    amendmentNumber?: string;
    amendmentType?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type AmendmentActions = {
  actionDate?: string;
  recordedVotes?: {
    chamber?: string;
    congress?: number;
    date?: string;
    rollNumber?: number;
    sessionNumber?: number;
    url?: string;
  }[];
  sourceSystem?: {
    code?: number;
    name?: string;
  };
  text?: string;
  type?: string;
  actionCode?: string;
};
export type GetAmendmentActionsResponse = {
  actions?: AmendmentActions[];
  pagination?: {
    count?: number;
  };
  request?: {
    amendmentNumber?: string;
    amendmentType?: string;
    amendmentUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type AmendmentCosponsors = {
  sponsorshipWithdrawnDate?: string;
  bioguideId?: string;
  firstName?: string;
  fullName?: string;
  isOriginalCosponsor?: boolean;
  lastName?: string;
  party?: string;
  sponsorshipDate?: string;
  state?: string;
  url?: string;
  middleName?: string;
};
export type GetAmendmentCosponsorsResponse = {
  cosponsors?: AmendmentCosponsors[];
  pagination?: {
    count?: number;
    countIncludingWithdrawnCosponsors?: number;
  };
  request?: {
    amendmentNumber?: string;
    amendmentType?: string;
    amendmentUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type AmendmentAmendments = {
  congress?: number;
  number?: string;
  type?: string;
  updateDate?: string;
  url?: string;
  latestAction?: {
    actionDate?: string;
    text?: string;
  };
  purpose?: string;
  description?: string;
};
export type GetAmendmentAmendmentsResponse = {
  amendments?: AmendmentAmendments[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    amendmentNumber?: string;
    amendmentType?: string;
    amendmentUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type AmendmentText = {
  date?: string;
  formats?: {
    type?: string;
    url?: string;
  }[];
  type?: string;
};
export type GeAmendmentTextsResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    amendmentNumber?: string;
    amendmentType?: string;
    amendmentUrl?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
  textVersions?: AmendmentText[];
};
export type Summaries = {
  actionDate?: string;
  actionDesc?: string;
  bill?: {
    congress?: number;
    number?: string;
    originChamber?: string;
    originChamberCode?: string;
    title?: string;
    type?: string;
    updateDateIncludingText?: string;
    url?: string;
  };
  currentChamber?: string;
  currentChamberCode?: string;
  lastSummaryUpdateDate?: string;
  text?: string;
  updateDate?: string;
  versionCode?: string;
};
export type GetSummariesResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
  summaries?: Summaries[];
};
export type GetSummariesByCongressResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
  summaries?: Summaries[];
};
export type GetSummariesByCongressAndBillTypeResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    billType?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
  summaries?: Summaries[];
};
export type Congresses = {
  endYear?: string;
  name?: string;
  sessions?: {
    chamber?: string;
    endDate?: string;
    number?: number | null;
    startDate?: string;
    type?: string;
  }[];
  startYear?: string;
  updateDate?: string;
  url?: string;
  number?: number;
};
export type GetCongressesResponse = {
  congresses?: Congresses[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetCongressByNumberResponse = {
  congress?: Congresses;
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetCurrentCongressResponse = {
  congress?: Congresses;
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type Members = {
  bioguideId?: string;
  depiction?: {
    attribution?: string;
    imageUrl?: string;
  };
  district?: number;
  name?: string;
  partyName?: string;
  state?: string;
  terms?: {
    item?: {
      chamber?: string;
      endYear?: number;
      startYear?: number;
    }[];
  };
  updateDate?: string;
  url?: string;
};
export type GetMembersResponse = {
  members?: Members[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type Member = {
  addressInformation?: {
    city?: string;
    district?: string;
    officeAddress?: string;
    phoneNumber?: string;
    zipCode?: number;
  };
  bioguideId?: string;
  birthYear?: string;
  cosponsoredLegislation?: {
    count?: number;
    url?: string;
  };
  currentMember?: boolean;
  depiction?: {
    attribution?: string;
    imageUrl?: string;
  };
  directOrderName?: string;
  district?: number;
  firstName?: string;
  honorificName?: string;
  invertedOrderName?: string;
  lastName?: string;
  leadership?: {
    congress?: number;
    type?: string;
    current?: boolean;
  }[];
  officialWebsiteUrl?: string;
  partyHistory?: {
    partyAbbreviation?: string;
    partyName?: string;
    startYear?: number;
  }[];
  previousNames?: {
    directOrderName?: string;
    endDate?: string;
    firstName?: string;
    invertedOrderName?: string;
    lastName?: string;
    startDate?: string;
    honorificName?: string;
    middleName?: string;
  }[];
  sponsoredLegislation?: {
    count?: number;
    url?: string;
  };
  state?: string;
  terms?: {
    chamber?: string;
    congress?: number;
    district?: number;
    endYear?: number;
    memberType?: string;
    startYear?: number;
    stateCode?: string;
    stateName?: string;
  }[];
  updateDate?: string;
  middleName?: string;
  nickName?: string;
  deathYear?: string;
  lastname?: string;
};
export type GetMemberByBioguideIdResponse = {
  member?: Member;
  request?: {
    bioguideId?: string;
    contentType?: string;
    format?: string;
  };
};
export type MemberSponsoredLegislation = {
  congress?: number;
  introducedDate?: string;
  latestAction?: {
    actionDate?: string;
    text?: string;
    actionTime?: string;
  } | null;
  number?: string;
  policyArea?: {
    name?: string | null;
  };
  title?: string;
  type?: string | null;
  url?: string;
  amendmentNumber?: string;
};
export type GetMemberSponsoredLegislationResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    bioguideId?: string;
    contentType?: string;
    format?: string;
  };
  sponsoredLegislation?: MemberSponsoredLegislation[];
};
export type GetMemberCosponsoredLegislationResponse = {
  cosponsoredLegislation?: MemberSponsoredLegislation[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    bioguideId?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetMembersByCongressNumberResponse = {
  members?: Members[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetMembersByStateCodeResponse = {
  members?: Members[];
  pagination?: {
    count?: number;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetMembersByStateAndDistrictResponse = {
  members?: Members[];
  pagination?: {
    count?: number;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetMembersByCongressStateAndDistrictResponse = {
  members?: Members[];
  pagination?: {
    count?: number;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type HouseVote = {
  congress?: number;
  identifier?: number;
  legislationNumber?: string;
  legislationType?: string;
  legislationUrl?: string;
  result?: string;
  rollCallNumber?: number;
  sessionNumber?: number;
  sourceDataURL?: string;
  startDate?: string;
  updateDate?: string;
  url?: string;
  voteType?: string;
  amendmentAuthor?: string;
  amendmentNumber?: string;
  amendmentType?: string;
};
export type GetHouseVotesResponse = {
  houseRollCallVotes?: HouseVote[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetHouseVotesByCongressResponse = {
  houseRollCallVotes?: HouseVote[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetHouseVotesByCongressAndSessionResponse = {
  houseRollCallVotes?: HouseVote[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    session?: string;
  };
};
export type HouseVoteNumber = {
  congress?: number;
  identifier?: number;
  legislationNumber?: string;
  legislationType?: string;
  legislationUrl?: string;
  result?: string;
  rollCallNumber?: number;
  sessionNumber?: number;
  sourceDataURL?: string;
  startDate?: string;
  updateDate?: string;
  votePartyTotal?: {
    nayTotal?: number;
    notVotingTotal?: number;
    party?: {
      name?: string;
      type?: string;
    };
    presentTotal?: number;
    voteParty?: string;
    yeaTotal?: number;
  }[];
  voteQuestion?: string;
  voteType?: string;
  amendmentAuthor?: string;
  amendmentNumber?: string;
  amendmentType?: string;
};
export type GetHouseVoteByCongressSessionAndVoteNumberResponse = {
  houseRollCallVote?: HouseVoteNumber;
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    session?: string;
  };
};
export type HouseVoteMembers = {
  congress?: number;
  identifier?: number;
  legislationNumber?: string;
  legislationType?: string;
  legislationUrl?: string;
  result?: string;
  results?: {
    bioguideID?: string;
    firstName?: string;
    lastName?: string;
    voteCast?: string;
    voteParty?: string;
    voteState?: string;
  }[];
  rollCallNumber?: number;
  sessionNumber?: number;
  sourceDataURL?: string;
  startDate?: string;
  updateDate?: string;
  voteQuestion?: string;
  voteType?: string;
};
export type GetHouseVoteMemberVotesResponse = {
  houseRollCallVoteMemberVotes?: HouseVoteMembers;
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    session?: string;
  };
};
export type Committees = {
  chamber?: string;
  committeeTypeCode?: string;
  name?: string;
  systemCode?: string;
  updateDate?: string;
  url?: string;
  subcommittees?: {
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
  parent?: {
    name?: string;
    systemCode?: string;
    url?: string;
  };
};
export type GetCommitteesResponse = {
  committees?: Committees[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteesByChamberResponse = {
  committees?: Committees[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    chamber?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteesByCongressResponse = {
  committees?: Committees[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteesByCongressAndChamberResponse = {
  committees?: Committees[];
  pagination?: {
    count?: number;
  };
  request?: {
    chamber?: string;
    contentType?: string;
    format?: string;
  };
};
export type CommitteeDetail = {
  bills?: {
    count?: number;
    url?: string;
  };
  committeeWebsiteUrl?: string;
  communications?: {
    count?: number;
    url?: string;
  };
  history?: {
    committeeTypeCode?: string;
    establishingAuthority?: string;
    libraryOfCongressName?: string;
    locLinkedDataId?: string;
    naraId?: string;
    officialName?: string;
    startDate?: string;
    superintendentDocumentNumber?: string;
    updateDate?: string;
    endDate?: string;
  }[];
  isCurrent?: boolean;
  nominations?: {
    count?: number;
    url?: string;
  };
  reports?: {
    count?: number;
    url?: string;
  };
  subcommittees?: {
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
  systemCode?: string;
  type?: string;
  updateDate?: string;
  parent?: {
    name?: string;
    systemCode?: string;
    url?: string;
  };
};
export type GetCommitteeByChamberAndCodeResponse = {
  committee?: CommitteeDetail;
  request?: {
    chamber?: string;
    contentType?: string;
    format?: string;
    systemCode?: string;
  };
};
export type GetCommitteeByCongressChamberAndCodeResponse = {
  committee?: CommitteeDetail;
  request?: {
    chamber?: string;
    contentType?: string;
    format?: string;
    systemCode?: string;
  };
};
export type CommitteeBills = {
  bills?: {
    actionDate?: string;
    congress?: number;
    number?: string;
    relationshipType?: string;
    type?: string;
    updateDate?: string;
    url?: string;
  }[];
  count?: number;
  url?: string;
};
export type GetCommitteeBillsResponse = {
  "committee-bills"?: CommitteeBills;
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    chamber?: string;
    committeeUrl?: string;
    contentType?: string;
    format?: string;
    systemCode?: string;
  };
};
export type CommitteeReports = {
  chamber?: string;
  citation?: string;
  congress?: number;
  number?: number;
  part?: number;
  type?: string;
  updateDate?: string;
  url?: string;
  cmte_rpt_id?: number;
};
export type GetCommitteeReportsByCommitteeResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  reports?: CommitteeReports[];
  request?: {
    chamber?: string;
    committeeUrl?: string;
    contentType?: string;
    format?: string;
    systemCode?: string;
  };
};
export type CommitteeNominations = {
  citation?: string;
  congress?: number;
  description?: string;
  latestAction?: {
    actionDate?: string;
    text?: string;
  };
  nominationType?: {
    isCivilian?: boolean;
    isMilitary?: boolean;
  };
  number?: number;
  partNumber?: string;
  receivedDate?: string;
  updateDate?: string;
  url?: string;
};
export type GetCommitteeNominationsResponse = {
  nominations?: CommitteeNominations[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    chamber?: string;
    committeeUrl?: string;
    contentType?: string;
    format?: string;
    systemCode?: string;
  };
};
export type CommitteeHouseCommunication = {
  chamber?: string;
  communicationType?: {
    code?: string;
    name?: string;
  };
  congress?: number;
  number?: number;
  referralDate?: string;
  updateDate?: string;
  url?: string;
};
export type GetCommitteeHouseCommunicationsResponse = {
  houseCommunications?: CommitteeHouseCommunication[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    chamber?: string;
    contentType?: string;
    format?: string;
    systemCode?: string;
  };
};
export type CommitteeSenateCommunication = {
  chamber?: string;
  communicationType?: {
    code?: string;
    name?: string;
  };
  congress?: number;
  number?: number;
  referralDate?: string;
  updateDate?: string;
  url?: string;
};
export type GetCommitteeSenateCommunicationsResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    chamber?: string;
    contentType?: string;
    format?: string;
    systemCode?: string;
  };
  senateCommunications?: CommitteeSenateCommunication[];
};
export type GetCommitteeReportsResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  reports?: CommitteeReports[];
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteeReportByCongressResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  reports?: CommitteeReports[];
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteeReportsByCongressAndTypeResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  reports?: CommitteeReports[];
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    reportType?: string;
  };
};
export type CommitteeReportsNumber = {
  associatedBill?: {
    congress?: number;
    number?: string;
    type?: string;
    url?: string;
  }[];
  chamber?: string;
  citation?: string;
  committees?: {
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
  congress?: number;
  isConferenceReport?: boolean;
  issueDate?: string;
  number?: number;
  part?: number;
  reportType?: string;
  sessionNumber?: number;
  text?: {
    count?: number;
    url?: string;
  };
  title?: string;
  type?: string;
  updateDate?: string;
  associatedTreaties?: {
    congress?: number;
    number?: number;
    part?: string;
    url?: string;
  }[];
};
export type GetCommitteeReportByCongressTypeAndNumberResponse = {
  committeeReports?: CommitteeReportsNumber[];
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    reportNumber?: string;
    reportType?: string;
  };
};
export type CommitteeReportsText = {
  formats?: {
    isErrata?: string;
    type?: string;
    url?: string;
  }[];
};
export type GetCommitteeReportTextResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    reportNumber?: string;
    reportType?: string;
  };
  text?: CommitteeReportsText[];
};
export type CommitteePrint = {
  chamber?: string;
  congress?: number;
  jacketNumber?: number;
  updateDate?: string;
  url?: string;
};
export type GetCommitteePrintsResponse = {
  committeePrints?: CommitteePrint[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteePrintsByCongressResponse = {
  committeePrints?: CommitteePrint[];
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteePrintsByCongressAndChamberResponse = {
  committeePrints?: CommitteePrint[];
  pagination?: {
    count?: number;
  };
  request?: {
    chamber?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type AssociatedBill = {
  congress?: number;
  number?: string;
  type?: string;
  url?: string;
};
export type CommitteePrintDetail = {
  chamber?: string;
  citation?: string;
  committees?: {
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
  congress?: number;
  jacketNumber?: number;
  text?: {
    count?: number;
    url?: string;
  };
  title?: string;
  updateDate?: string;
  number?: string;
  associatedBills?: AssociatedBill[];
};
export type GetCommitteePrintByCongressChamberAndJacketNumberResponse = {
  committeePrint?: CommitteePrintDetail[];
  pagination?: {
    count?: number;
  };
  request?: {
    chamber?: string;
    congress?: string;
    contentType?: string;
    format?: string;
    jacketNumber?: string;
  };
};
export type CommitteePrintDetailText = {
  type?: string;
  url?: string;
};
export type GetCommitteePrintTextResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    chamber?: string;
    congress?: string;
    contentType?: string;
    format?: string;
    jacketNumber?: string;
  };
  text?: CommitteePrintDetailText[];
};
export type CommitteeMeeting = {
  chamber?: string;
  congress?: number;
  eventId?: string;
  updateDate?: string;
  url?: string;
};
export type GetCommitteeMeetingsResponse = {
  committeeMeetings?: CommitteeMeeting[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteeMeetingsByCongressResponse = {
  committeeMeetings?: CommitteeMeeting[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetCommitteeMeetingsByCongressAndChamberResponse = {
  committeeMeetings?: CommitteeMeeting[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    chamber?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type CommitteeMeetingDetail = {
  chamber?: string;
  committees?: {
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
  congress?: number;
  date?: string;
  eventId?: string;
  location?: {
    building?: string;
    room?: string;
    address?: string;
  };
  meetingDocuments?: {
    description?: string;
    documentType?: string;
    format?: string;
    name?: string;
    url?: string;
  }[];
  meetingStatus?: string;
  relatedItems?: {
    bills?: {
      congress?: number;
      number?: string;
      type?: string;
      url?: string;
    }[];
    nominations?: {
      congress?: number;
      number?: number;
      part?: string;
      url?: string;
    }[];
    treaties?: {
      congress?: number;
      number?: number;
      part?: string;
      url?: string;
    }[];
  };
  title?: string;
  type?: string;
  updateDate?: string;
  videos?: {
    name?: string;
    url?: string;
  }[];
  witnessDocuments?: {
    documentType?: string;
    format?: string;
    url?: string;
  }[];
  witnesses?: {
    name?: string;
    organization?: string;
    position?: string;
  }[];
  hearingTranscript?: {
    jacketNumber?: number;
    url?: string;
  }[];
  isManuallyCurated?: boolean;
  eventid?: string;
};
export type GetCommitteeMeetingByCongressChamberAndEventIdResponse = {
  committeeMeeting?: CommitteeMeetingDetail;
  request?: {
    chamber?: string;
    congress?: string;
    contentType?: string;
    eventId?: string;
    format?: string;
  };
};
export type Hearings = {
  chamber?: string;
  congress?: number;
  jacketNumber?: number;
  number?: number;
  updateDate?: string;
  url?: string;
  part?: number;
};
export type GetHearingsResponse = {
  hearings?: Hearings[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetHearingsByCongressResponse = {
  hearings?: Hearings[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetHearingsByCongressAndChamberResponse = {
  hearings?: Hearings[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    chamber?: string;
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type HearingDetail = {
  chamber?: string;
  citation?: string;
  committees?: {
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
  congress?: number;
  dates?: {
    date?: string;
  }[];
  formats?: {
    type?: string;
    url?: string;
  }[];
  jacketNumber?: number;
  libraryOfCongressIdentifier?: string;
  number?: number;
  title?: string;
  updateDate?: string;
  associatedMeeting?: {
    eventId?: string;
    url?: string;
  };
  libraryOfCongressidentifier?: string;
};
export type GetHearingByCongressChamberAndJacketNumberResponse = {
  hearing?: HearingDetail;
  request?: {
    chamber?: string;
    congress?: string;
    contentType?: string;
    format?: string;
    jacketNumber?: string;
  };
};
export type GetCongressionalRecordsResponse = {
  Results?: {
    IndexStart?: number;
    Issues?: {
      Congress?: string;
      Id?: number;
      Issue?: string;
      Links?: {
        Digest?: {
          Label?: string;
          Ordinal?: number;
          PDF?: {
            Part?: string;
            Url?: string;
          }[];
        };
        FullRecord?: {
          Label?: string;
          Ordinal?: number;
          PDF?: {
            Part?: string;
            Url?: string;
          }[];
        };
        House?: {
          Label?: string;
          Ordinal?: number;
          PDF?: {
            Part?: string;
            Url?: string;
          }[];
        };
        Remarks?: {
          Label?: string;
          Ordinal?: number;
          PDF?: {
            Part?: string;
            Url?: string;
          }[];
        };
        Senate?: {
          Label?: string;
          Ordinal?: number;
          PDF?: {
            Part?: string;
            Url?: string;
          }[];
        };
      };
      PublishDate?: string;
      Session?: string;
      Volume?: string;
    }[];
    SetSize?: number;
    TotalCount?: number;
  };
  Status?: {
    Code?: string;
    Message?: string;
  };
};
export type DailyCongressionalRecord = {
  congress?: number;
  issueDate?: string;
  issueNumber?: string;
  sessionNumber?: number;
  updateDate?: string;
  url?: string;
  volumeNumber?: number;
};
export type GetDailyCongressionalRecordsResponse = {
  dailyCongressionalRecord?: DailyCongressionalRecord[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetDailyCongressionalRecordsByVolumeNumberResponse = {
  dailyCongressionalRecord?: DailyCongressionalRecord[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
    volumeNumber?: string;
  };
};
export type FullIssue = {
  articles?: {
    count?: number;
    url?: string;
  };
  entireIssue?: {
    part?: string;
    type?: string;
    url?: string;
  }[];
  sections?: {
    endPage?: string;
    name?: string;
    startPage?: string;
    text?: {
      type?: string;
      url?: string;
    }[];
  }[];
};
export type DailyCongressionalRecordIssue = {
  congress?: number;
  fullIssue?: {
    articles?: {
      count?: number;
      url?: string;
    };
    entireIssue?: {
      part?: string;
      type?: string;
      url?: string;
    }[];
    sections?: {
      endPage?: string;
      name?: string;
      startPage?: string;
      text?: {
        type?: string;
        url?: string;
        part?: string;
      }[];
    }[];
  };
  issueDate?: string;
  issueNumber?: string;
  sessionNumber?: number;
  updateDate?: string;
  url?: string;
  volumeNumber?: number;
  issue?: {
    congress?: number;
    fullIssue?: FullIssue;
    issueDate?: string;
    issueNumber?: string;
    sessionNumber?: number;
    updateDate?: string;
    url?: string;
    volumeNumber?: number;
  };
};
export type GetDailyCongressionalRecordIssueResponse = {
  issue?: DailyCongressionalRecordIssue;
  request?: {
    contentType?: string;
    format?: string;
    issueNumber?: string;
    volumeNumber?: string;
  };
};
export type SectionArticle = {
  endPage?: string;
  startPage?: string;
  text?: {
    type?: string;
    url?: string;
  }[];
  title?: string;
};
export type Article = {
  name?: string;
  sectionArticles?: SectionArticle[];
};
export type DailyCongressionalRecordArticles = {
  name?: string;
  sectionArticles?: {
    endPage?: string;
    startPage?: string;
    text?: {
      type?: string;
      url?: string;
    }[];
    title?: string;
  }[];
  articles?: Article[];
};
export type GetDailyCongressionalRecordIssueArticlesResponse = {
  articles?: DailyCongressionalRecordArticles[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
    issueNumber?: string;
    volumeNumber?: string;
  };
};
export type BoundCongressionalRecord2 = {
  congress?: number;
  date?: string;
  sessionNumber?: number;
  updateDate?: string;
  url?: string;
  volumeNumber?: number;
};
export type BoundCongressionalRecord = {
  congress?: number;
  date?: string;
  sessionNumber?: number;
  updateDate?: string;
  url?: string;
  volumeNumber?: number;
  boundCongressionalRecord?: BoundCongressionalRecord2[];
  sections?: {
    endPage?: number;
    name?: string;
    startPage?: number;
  }[];
  dailyDigest?: {
    endPage?: number;
    startPage?: number;
    text?: {
      type?: string;
      url?: string;
    }[];
  };
};
export type GetBoundCongressionalRecordsResponse = {
  boundCongressionalRecord?: BoundCongressionalRecord[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetBoundCongressionalRecordsByYearResponse = {
  boundCongressionalRecord?: BoundCongressionalRecord[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetBoundCongressionalRecordsByYearAndMonthResponse = {
  boundCongressionalRecord?: BoundCongressionalRecord[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetBoundCongressionalRecordsByYearMonthAndDayResponse = {
  boundCongressionalRecord?: BoundCongressionalRecord[];
  pagination?: {
    count?: number;
  };
  request?: {
    contentType?: string;
    day?: string;
    format?: string;
    month?: string;
    year?: string;
  };
};
export type CommunicationType = {
  code?: string;
  name?: string;
};
export type HouseCommunication = {
  chamber?: string;
  communicationType?: CommunicationType;
  congressNumber?: number;
  number?: string;
  updateDate?: string;
  url?: string;
};
export type HouseCommunications = {
  chamber?: string;
  communicationType?: {
    code?: string;
    name?: string;
  };
  congress?: number;
  number?: number;
  updateDate?: string;
  url?: string;
  houseCommunications?: HouseCommunication[];
};
export type GetHouseCommunicationsResponse = {
  houseCommunications?: HouseCommunications[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetHouseCommunicationsByCongressResponse = {
  houseCommunications?: HouseCommunications[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetHouseCommunicationsByCongressAndTypeResponse = {
  houseCommunications?: HouseCommunications[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    execCommunicationType?: string;
    format?: string;
  };
};
export type HouseCommunicationTypeNumber = {
  abstract?: string;
  chamber?: string;
  committees?: {
    name?: string;
    referralDate?: string;
    systemCode?: string;
    url?: string;
  }[];
  communicationType?: {
    code?: string;
    name?: string;
  };
  congress?: number;
  congressionalRecordDate?: string;
  isRulemaking?: string;
  legalAuthority?: string;
  matchingRequirements?: {
    number?: number;
    url?: string;
  }[];
  number?: number;
  reportNature?: string;
  sessionNumber?: number;
  submittingAgency?: string;
  submittingOfficial?: string;
  updateDate?: string;
};
export type GetHouseCommunicationsByCongressTypeAndNumberResponse = {
  houseCommunication?: HouseCommunicationTypeNumber;
  request?: {
    communicationNum?: string;
    congress?: string;
    contentType?: string;
    execCommunicationType?: string;
    format?: string;
  };
};
export type HouseRequirement = {
  number?: number;
  updateDate?: string;
  url?: string;
};
export type HouseRequirements = {
  number?: number;
  updateDate?: string;
  url?: string;
  houseRequirements?: HouseRequirement[];
};
export type GetHouseRequirementsResponse = {
  houseRequirements?: HouseRequirements[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type MatchCommunication = {
  count?: number;
  url?: string;
};
export type HouseRequirement2 = {
  activeRecord?: boolean;
  frequency?: string;
  legalAuthority?: string;
  matchingCommunications?: {
    count?: number;
    url?: string;
  };
  nature?: string;
  number?: number;
  parentAgency?: string;
  submittingAgency?: string;
  updateDate?: string;
  submittingOfficial?: string;
  houseRequirement?: {
    activeRecord?: boolean;
    frequency?: string;
    legalAuthority?: string;
    matchingCommunications?: MatchCommunication;
    nature?: string;
    number?: number;
    parentAgency?: string;
    submittingAgency?: string;
    updateDate?: string;
  };
};
export type GetHouseRequirementByNumberResponse = {
  houseRequirement?: HouseRequirement2;
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type MatchCommunications2 = {
  chamber?: string;
  communicationType?: CommunicationType;
  congress?: number;
  number?: number;
  url?: string;
};
export type MatchCommunications = {
  chamber?: string;
  communicationType?: {
    code?: string;
    name?: string;
  };
  congress?: number;
  number?: number;
  url?: string;
  matchCommunications?: MatchCommunications2[];
};
export type GetHouseRequirementMatchingCommunicationsResponse = {
  matchingCommunications?: MatchCommunications[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type SenateCommunication = {
  chamber?: string;
  communicationType?: CommunicationType;
  congress?: number;
  number?: string;
  updateDate?: string;
  url?: string;
};
export type SenateCommunications = {
  chamber?: string;
  communicationType?: {
    code?: string;
    name?: string;
  };
  congress?: number;
  number?: number;
  updateDate?: string;
  url?: string;
  senateCommunications?: SenateCommunication[];
};
export type GetSenateCommunicationsResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
  senateCommunications?: SenateCommunications[];
};
export type GetSenateCommunicationsByCongressResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
  senateCommunications?: SenateCommunications[];
};
export type GetSenateCommunicationsByCongressAndTypeResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    execCommunicationType?: string;
    format?: string;
  };
  senateCommunications?: SenateCommunications[];
};
export type SenateCommunicationTypeNumber = {
  abstract?: string;
  chamber?: string;
  committees?: {
    name?: string;
    referralDate?: string;
    systemCode?: string;
    url?: string;
  }[];
  communicationType?: {
    code?: string;
    name?: string;
  };
  congress?: number;
  congressionalRecordDate?: string;
  number?: number;
  sessionNumber?: number;
  updateDate?: string;
};
export type GetSenateCommunicationByCongressTypeAndNumberResponse = {
  request?: {
    communicationNum?: string;
    congress?: string;
    contentType?: string;
    execCommunicationType?: string;
    format?: string;
  };
  senateCommunication?: SenateCommunicationTypeNumber;
};
export type LatestNominationAction = {
  actionDate?: string;
  text?: string;
};
export type NominationType = {
  isCivilian?: boolean;
  isMilitary?: boolean;
};
export type Nomination = {
  citation?: string;
  congress?: number;
  description?: string;
  latestAction?: LatestNominationAction;
  nominationType?: NominationType;
  number?: number;
  organization?: string;
  partNumber?: string;
  receivedDate?: string;
  updateDate?: string;
  url?: string;
};
export type Nominations = {
  citation?: string;
  congress?: number;
  description?: string;
  latestAction?: {
    actionDate?: string;
    text?: string;
  };
  nominationType?: {
    isCivilian?: boolean;
    isMilitary?: boolean;
  };
  number?: number;
  organization?: string;
  partNumber?: string;
  receivedDate?: string;
  updateDate?: string;
  url?: string;
  nominations?: Nomination[];
};
export type GetNominationsResponse = {
  nominations?: Nominations[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type GetNominationsByCongressResponse = {
  nominations?: Nominations[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type Nominee = {
  nomineeCount?: number;
  ordinal?: number;
  organization?: string;
  positionTitle?: string;
  url?: string;
};
export type Nomination2 = {
  actions?: {
    count?: number;
    url?: string;
  };
  authorityDate?: string;
  citation?: string;
  committees?: {
    count?: number;
    url?: string;
  };
  congress?: number;
  description?: string;
  latestAction?: {
    actionDate?: string;
    text?: string;
  };
  nominationType?: {
    isCivilian?: boolean;
    isMilitary?: boolean;
  };
  nominees?: {
    nomineeCount?: number;
    ordinal?: number;
    organization?: string;
    positionTitle?: string;
    url?: string;
  }[];
  number?: number;
  partNumber?: string;
  receivedDate?: string;
  updateDate?: string;
  nomination?: {
    actions?: {
      count?: number;
      url?: string;
    };
    authorityDate?: string;
    citation?: string;
    committees?: {
      count?: number;
      url?: string;
    };
    congress?: number;
    description?: string;
    hearings?: {
      count?: number;
      url?: string;
    };
    latestAction?: {
      actionDate?: string;
      text?: string;
    };
    nominationType?: NominationType;
    nominees?: Nominee[];
    number?: number;
    partNumber?: string;
    receivedDate?: string;
    updateDate?: string;
  };
  isPrivileged?: boolean;
};
export type GetNominationByCongressAndNumberResponse = {
  nomination?: Nomination2;
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    number?: string;
  };
};
export type NominationNominee = {
  firstName?: string;
  lastName?: string;
  middleName?: string;
  ordinal?: number;
  state?: string;
  suffix?: string;
  nominees?: Nominee[];
  prefix?: string;
  effectiveDate?: string;
  predecessorName?: string;
};
export type GetNomineesForNominationPositionResponse = {
  nominees?: NominationNominee[];
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    number?: string;
  };
};
export type Senatecommittee = {
  name?: string;
  systemCode?: string;
  url?: string;
};
export type NomineeAction = {
  actionCode?: string;
  actionDate?: string;
  committees?: Senatecommittee[];
  text?: string;
  type?: string;
};
export type NominationActions = {
  actionCode?: string;
  actionDate?: string;
  text?: string;
  type?: string;
  committees?: {
    name?: string;
    systemCode?: string;
    url?: string;
  }[];
  actions?: NomineeAction[];
};
export type GetNominationActionsResponse = {
  actions?: NominationActions[];
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    nominationUrl?: string;
    number?: string;
  };
};
export type Activity = {
  date?: string;
  name?: string;
};
export type NominationCommittee = {
  activities?: Activity[];
  chamber?: string;
  name?: string;
  systemCode?: string;
  type?: string;
  url?: string;
};
export type NominationCommittees = {
  activities?: {
    date?: string;
    name?: string;
  }[];
  chamber?: string;
  name?: string;
  systemCode?: string;
  type?: string;
  url?: string;
  committees?: NominationCommittee[];
};
export type GetNominationCommitteesResponse = {
  committees?: NominationCommittees[];
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    nominationUrl?: string;
    number?: string;
  };
};
export type NominationHearing2 = {
  chamber?: string;
  citation?: string;
  date?: string;
  jacketNumber?: number;
  number?: number;
};
export type NominationHearing = {
  chamber?: string;
  citation?: string;
  date?: string;
  jacketNumber?: number;
  number?: number;
  hearings?: NominationHearing2[];
  partNumber?: string;
};
export type GetNominationHearingsResponse = {
  hearings?: NominationHearing[];
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
    nominationUrl?: string;
    number?: string;
  };
};
export type Crsreport = {
  contentType?: string;
  id?: string;
  publishDate?: string;
  status?: string;
  title?: string;
  updateDate?: string;
  url?: string;
  version?: number;
};
export type CrsReport = {
  contentType?: string;
  id?: string;
  publishDate?: string;
  status?: string;
  title?: string;
  updateDate?: string;
  url?: string;
  version?: number;
  CRSReports?: Crsreport[];
};
export type GetCrsReportsResponse = {
  CRSReports?: CrsReport[];
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
};
export type CrsReportDetail = {
  authors?: {
    author?: string;
  }[];
  contentType?: string;
  currentVersion?: number;
  formats?: {
    format?: string;
    url?: string;
  }[];
  id?: string;
  publishDate?: string;
  relatedMaterials?: {
    URL?: string;
    congress?: number;
    number?: number | string;
    title?: string | null;
    type?: string;
  }[];
  status?: string;
  summary?: string;
  title?: string;
  topics?: {
    topic?: string;
  }[];
  updateDate?: string;
  url?: string;
  version?: number;
};
export type GetCrsReportByNumberResponse = {
  CRSReport?: CrsReportDetail;
  request?: {
    contentType?: string;
    format?: string;
    report_id?: string;
  };
};
export type Treaty2 = {
  congressReceived?: number;
  congressConsidered?: number;
  number?: number;
  parts?: object;
  suffix?: string;
  topic?: string;
  transmittedDate?: string;
  updateDate?: string;
  url?: string;
};
export type Treaty = {
  congressConsidered?: number | null;
  congressReceived?: number;
  number?: number;
  parts?: {
    count?: number;
    urls?: string[];
  };
  suffix?: string;
  topic?: string | null;
  transmittedDate?: string | null;
  updateDate?: string;
  url?: string;
  treaties?: Treaty2[];
};
export type GetTreatiesResponse = {
  pagination?: {
    count?: number;
    next?: string;
  };
  request?: {
    contentType?: string;
    format?: string;
  };
  treaties?: Treaty[];
};
export type GetTreatiesByCongressResponse = {
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
  treaties?: Treaty[];
};
export type TreatyDetail = {
  actions?: {
    count?: number;
    url?: string;
  };
  congressConsidered?: number | null;
  congressReceived?: number;
  countriesParties?: {
    name?: string;
  }[];
  inForceDate?: string | null;
  indexTerms?: {
    name?: string;
  }[];
  number?: number;
  oldNumber?: string | null;
  oldNumberDisplayName?: string | null;
  parts?: {};
  relatedDocs?: any[];
  resolutionText?: string | null;
  suffix?: string;
  titles?: {
    title?: string;
    titleType?: string;
  }[];
  topic?: string | null;
  transmittedDate?: string | null;
  updateDate?: string;
  treaty?: {
    actions?: {
      count?: number;
      url?: string;
    };
    congressConsidered?: number;
    congressReceived?: number;
    countriesParties?: {
      name?: string;
    }[];
    inForceDate?: string;
    indexTerms?: {
      name?: string;
    }[];
    number?: number;
    oldNumber?: string;
    oldNumberDisplayName?: string;
    parts?: object;
    relatedDocs?: object[];
    resolutionText?: string;
    suffix?: string;
    titles?: {
      title?: string;
      titleType?: string;
    }[];
    topic?: string;
    transmitted?: string;
    updateDate?: string;
  };
};
export type GetTreatyByCongressAndNumberResponse = {
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
  treaty?: TreatyDetail[];
};
export type GetTreatyPartitionResponse = {
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
  treaty?: TreatyDetail[];
};
export type TreatyAction = {
  actionCode?: string;
  actionDate?: string;
  committee?: Senatecommittee;
  text?: string;
  type?: string;
};
export type TreatyActions = {
  actionCode?: string | null;
  actionDate?: string;
  committee?: {
    name?: string;
    systemCode?: string;
    url?: string;
  } | null;
  text?: string;
  type?: string | null;
  actions?: TreatyAction[];
};
export type GetTreatyActionsResponse = {
  actions?: TreatyActions[];
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type GetTreatyPartitionActionsResponse = {
  actions?: TreatyActions[];
  pagination?: {
    count?: number;
  };
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
};
export type TreatySubcommittee = {
  activities?: {
    date?: string;
    name?: string;
  }[];
  name?: string;
  systemCode?: string;
  url?: string;
};
export type TreatyCommittee = {
  activities?: {
    date?: string;
    name?: string;
  }[];
  chamber?: string;
  name?: string;
  subcommittees?: TreatySubcommittee[];
  systemCode?: string;
  type?: string;
  url?: string;
};
export type TreatyCommittees = {
  activities?: {
    date?: string;
    name?: string;
  }[];
  chamber?: string;
  name?: string;
  subcommittees?: any[];
  systemCode?: string;
  type?: string;
  url?: string;
  treatyCommittees?: TreatyCommittee[];
};
export type GetTreatyCommitteesResponse = {
  request?: {
    congress?: string;
    contentType?: string;
    format?: string;
  };
  treatyCommittees?: TreatyCommittees[];
};
export const {
  useGetBillsQuery,
  useLazyGetBillsQuery,
  useGetBillsByCongressQuery,
  useLazyGetBillsByCongressQuery,
  useGetBillsByCongressAndBillTypeQuery,
  useLazyGetBillsByCongressAndBillTypeQuery,
  useGetBillQuery,
  useLazyGetBillQuery,
  useGetBillActionsQuery,
  useLazyGetBillActionsQuery,
  useGetBillAmendmentsQuery,
  useLazyGetBillAmendmentsQuery,
  useGetBillCommitteesQuery,
  useLazyGetBillCommitteesQuery,
  useGetBillCosponsorsQuery,
  useLazyGetBillCosponsorsQuery,
  useGetBillRelatedBillsQuery,
  useLazyGetBillRelatedBillsQuery,
  useGetBillSubjectsQuery,
  useLazyGetBillSubjectsQuery,
  useGetBillSummariesQuery,
  useLazyGetBillSummariesQuery,
  useGetBillTextsQuery,
  useLazyGetBillTextsQuery,
  useGetBillTitlesQuery,
  useLazyGetBillTitlesQuery,
  useGetLawsByCongressQuery,
  useLazyGetLawsByCongressQuery,
  useGetLawsByCongressAndLawTypeQuery,
  useLazyGetLawsByCongressAndLawTypeQuery,
  useGetLawQuery,
  useLazyGetLawQuery,
  useGetAmendmentsQuery,
  useLazyGetAmendmentsQuery,
  useGetAmendmentsByCongressQuery,
  useLazyGetAmendmentsByCongressQuery,
  useGetAmendmentsByCongressAndTypeQuery,
  useLazyGetAmendmentsByCongressAndTypeQuery,
  useGetAmendmentQuery,
  useLazyGetAmendmentQuery,
  useGetAmendmentActionsQuery,
  useLazyGetAmendmentActionsQuery,
  useGetAmendmentCosponsorsQuery,
  useLazyGetAmendmentCosponsorsQuery,
  useGetAmendmentAmendmentsQuery,
  useLazyGetAmendmentAmendmentsQuery,
  useGeAmendmentTextsQuery,
  useLazyGeAmendmentTextsQuery,
  useGetSummariesQuery,
  useLazyGetSummariesQuery,
  useGetSummariesByCongressQuery,
  useLazyGetSummariesByCongressQuery,
  useGetSummariesByCongressAndBillTypeQuery,
  useLazyGetSummariesByCongressAndBillTypeQuery,
  useGetCongressesQuery,
  useLazyGetCongressesQuery,
  useGetCongressByNumberQuery,
  useLazyGetCongressByNumberQuery,
  useGetCurrentCongressQuery,
  useLazyGetCurrentCongressQuery,
  useGetMembersQuery,
  useLazyGetMembersQuery,
  useGetMemberByBioguideIdQuery,
  useLazyGetMemberByBioguideIdQuery,
  useGetMemberSponsoredLegislationQuery,
  useLazyGetMemberSponsoredLegislationQuery,
  useGetMemberCosponsoredLegislationQuery,
  useLazyGetMemberCosponsoredLegislationQuery,
  useGetMembersByCongressNumberQuery,
  useLazyGetMembersByCongressNumberQuery,
  useGetMembersByStateCodeQuery,
  useLazyGetMembersByStateCodeQuery,
  useGetMembersByStateAndDistrictQuery,
  useLazyGetMembersByStateAndDistrictQuery,
  useGetMembersByCongressStateAndDistrictQuery,
  useLazyGetMembersByCongressStateAndDistrictQuery,
  useGetHouseVotesQuery,
  useLazyGetHouseVotesQuery,
  useGetHouseVotesByCongressQuery,
  useLazyGetHouseVotesByCongressQuery,
  useGetHouseVotesByCongressAndSessionQuery,
  useLazyGetHouseVotesByCongressAndSessionQuery,
  useGetHouseVoteByCongressSessionAndVoteNumberQuery,
  useLazyGetHouseVoteByCongressSessionAndVoteNumberQuery,
  useGetHouseVoteMemberVotesQuery,
  useLazyGetHouseVoteMemberVotesQuery,
  useGetCommitteesQuery,
  useLazyGetCommitteesQuery,
  useGetCommitteesByChamberQuery,
  useLazyGetCommitteesByChamberQuery,
  useGetCommitteesByCongressQuery,
  useLazyGetCommitteesByCongressQuery,
  useGetCommitteesByCongressAndChamberQuery,
  useLazyGetCommitteesByCongressAndChamberQuery,
  useGetCommitteeByChamberAndCodeQuery,
  useLazyGetCommitteeByChamberAndCodeQuery,
  useGetCommitteeByCongressChamberAndCodeQuery,
  useLazyGetCommitteeByCongressChamberAndCodeQuery,
  useGetCommitteeBillsQuery,
  useLazyGetCommitteeBillsQuery,
  useGetCommitteeReportsByCommitteeQuery,
  useLazyGetCommitteeReportsByCommitteeQuery,
  useGetCommitteeNominationsQuery,
  useLazyGetCommitteeNominationsQuery,
  useGetCommitteeHouseCommunicationsQuery,
  useLazyGetCommitteeHouseCommunicationsQuery,
  useGetCommitteeSenateCommunicationsQuery,
  useLazyGetCommitteeSenateCommunicationsQuery,
  useGetCommitteeReportsQuery,
  useLazyGetCommitteeReportsQuery,
  useGetCommitteeReportByCongressQuery,
  useLazyGetCommitteeReportByCongressQuery,
  useGetCommitteeReportsByCongressAndTypeQuery,
  useLazyGetCommitteeReportsByCongressAndTypeQuery,
  useGetCommitteeReportByCongressTypeAndNumberQuery,
  useLazyGetCommitteeReportByCongressTypeAndNumberQuery,
  useGetCommitteeReportTextQuery,
  useLazyGetCommitteeReportTextQuery,
  useGetCommitteePrintsQuery,
  useLazyGetCommitteePrintsQuery,
  useGetCommitteePrintsByCongressQuery,
  useLazyGetCommitteePrintsByCongressQuery,
  useGetCommitteePrintsByCongressAndChamberQuery,
  useLazyGetCommitteePrintsByCongressAndChamberQuery,
  useGetCommitteePrintByCongressChamberAndJacketNumberQuery,
  useLazyGetCommitteePrintByCongressChamberAndJacketNumberQuery,
  useGetCommitteePrintTextQuery,
  useLazyGetCommitteePrintTextQuery,
  useGetCommitteeMeetingsQuery,
  useLazyGetCommitteeMeetingsQuery,
  useGetCommitteeMeetingsByCongressQuery,
  useLazyGetCommitteeMeetingsByCongressQuery,
  useGetCommitteeMeetingsByCongressAndChamberQuery,
  useLazyGetCommitteeMeetingsByCongressAndChamberQuery,
  useGetCommitteeMeetingByCongressChamberAndEventIdQuery,
  useLazyGetCommitteeMeetingByCongressChamberAndEventIdQuery,
  useGetHearingsQuery,
  useLazyGetHearingsQuery,
  useGetHearingsByCongressQuery,
  useLazyGetHearingsByCongressQuery,
  useGetHearingsByCongressAndChamberQuery,
  useLazyGetHearingsByCongressAndChamberQuery,
  useGetHearingByCongressChamberAndJacketNumberQuery,
  useLazyGetHearingByCongressChamberAndJacketNumberQuery,
  useGetCongressionalRecordsQuery,
  useLazyGetCongressionalRecordsQuery,
  useGetDailyCongressionalRecordsQuery,
  useLazyGetDailyCongressionalRecordsQuery,
  useGetDailyCongressionalRecordsByVolumeNumberQuery,
  useLazyGetDailyCongressionalRecordsByVolumeNumberQuery,
  useGetDailyCongressionalRecordIssueQuery,
  useLazyGetDailyCongressionalRecordIssueQuery,
  useGetDailyCongressionalRecordIssueArticlesQuery,
  useLazyGetDailyCongressionalRecordIssueArticlesQuery,
  useGetBoundCongressionalRecordsQuery,
  useLazyGetBoundCongressionalRecordsQuery,
  useGetBoundCongressionalRecordsByYearQuery,
  useLazyGetBoundCongressionalRecordsByYearQuery,
  useGetBoundCongressionalRecordsByYearAndMonthQuery,
  useLazyGetBoundCongressionalRecordsByYearAndMonthQuery,
  useGetBoundCongressionalRecordsByYearMonthAndDayQuery,
  useLazyGetBoundCongressionalRecordsByYearMonthAndDayQuery,
  useGetHouseCommunicationsQuery,
  useLazyGetHouseCommunicationsQuery,
  useGetHouseCommunicationsByCongressQuery,
  useLazyGetHouseCommunicationsByCongressQuery,
  useGetHouseCommunicationsByCongressAndTypeQuery,
  useLazyGetHouseCommunicationsByCongressAndTypeQuery,
  useGetHouseCommunicationsByCongressTypeAndNumberQuery,
  useLazyGetHouseCommunicationsByCongressTypeAndNumberQuery,
  useGetHouseRequirementsQuery,
  useLazyGetHouseRequirementsQuery,
  useGetHouseRequirementByNumberQuery,
  useLazyGetHouseRequirementByNumberQuery,
  useGetHouseRequirementMatchingCommunicationsQuery,
  useLazyGetHouseRequirementMatchingCommunicationsQuery,
  useGetSenateCommunicationsQuery,
  useLazyGetSenateCommunicationsQuery,
  useGetSenateCommunicationsByCongressQuery,
  useLazyGetSenateCommunicationsByCongressQuery,
  useGetSenateCommunicationsByCongressAndTypeQuery,
  useLazyGetSenateCommunicationsByCongressAndTypeQuery,
  useGetSenateCommunicationByCongressTypeAndNumberQuery,
  useLazyGetSenateCommunicationByCongressTypeAndNumberQuery,
  useGetNominationsQuery,
  useLazyGetNominationsQuery,
  useGetNominationsByCongressQuery,
  useLazyGetNominationsByCongressQuery,
  useGetNominationByCongressAndNumberQuery,
  useLazyGetNominationByCongressAndNumberQuery,
  useGetNomineesForNominationPositionQuery,
  useLazyGetNomineesForNominationPositionQuery,
  useGetNominationActionsQuery,
  useLazyGetNominationActionsQuery,
  useGetNominationCommitteesQuery,
  useLazyGetNominationCommitteesQuery,
  useGetNominationHearingsQuery,
  useLazyGetNominationHearingsQuery,
  useGetCrsReportsQuery,
  useLazyGetCrsReportsQuery,
  useGetCrsReportByNumberQuery,
  useLazyGetCrsReportByNumberQuery,
  useGetTreatiesQuery,
  useLazyGetTreatiesQuery,
  useGetTreatiesByCongressQuery,
  useLazyGetTreatiesByCongressQuery,
  useGetTreatyByCongressAndNumberQuery,
  useLazyGetTreatyByCongressAndNumberQuery,
  useGetTreatyPartitionQuery,
  useLazyGetTreatyPartitionQuery,
  useGetTreatyActionsQuery,
  useLazyGetTreatyActionsQuery,
  useGetTreatyPartitionActionsQuery,
  useLazyGetTreatyPartitionActionsQuery,
  useGetTreatyCommitteesQuery,
  useLazyGetTreatyCommitteesQuery,
} = injectedRtkApi;
