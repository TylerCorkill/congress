import type { StubRoutes } from '../fetchStub';

// One record of each Record page as the API sends it, and the words both apps must show for
// it: the web's test (apps/web/components/browse/details/recordPages.test.tsx) and the
// phone's (apps/mobile/src/screens/browse/recordPages.test.tsx) read the same ones, each
// drawing its page through the shared hook. The dates are in 2025 so that they keep their year.

export type RecordPageCase = {
  routes: StubRoutes;
  /** Text that must be on the page. */
  words: string[];
  /** The pieces of text that follow the heading "At a glance", in order. */
  glance?: string[];
  /** Page counts: each number beside its label (the web puts the label first in the markup). */
  tiles?: [value: string, label: string][];
  /** Text to wait for, which arrives after the record itself. */
  last: string;
};

const committee = { name: 'Ways and Means Committee', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json', referralDate: '2025-02-02' };

const daily: RecordPageCase = {
  routes: {
    '/api/cg/daily-congressional-record/171/22': {
      body: {
        issue: {
          issueDate: '2025-02-01T05:00:00Z',
          congress: 119,
          sessionNumber: 1,
          fullIssue: {
            articles: { count: 2 },
            entireIssue: [{ type: 'PDF', url: 'https://x.gov/full.pdf' }],
            sections: [
              { name: 'Senate Section', startPage: 'S1', endPage: 'S240' },
              { name: 'House Section', startPage: 'H1', endPage: 'H55' },
            ],
          },
        },
      },
    },
    '/api/cg/daily-congressional-record/171/22/articles': {
      body: {
        articles: [
          { name: 'Senate Section', sectionArticles: [{ title: 'PRAYER; Congressional Record Vol. 171, No. 22', startPage: 'S1', text: [{ type: 'PDF', url: 'https://x.gov/1.pdf' }] }] },
          { name: 'House Section', sectionArticles: [{ title: 'MORNING-HOUR DEBATE', startPage: 'H1', text: [] }] },
        ],
      },
    },
  },
  words: ['Congressional Record, Volume 171, No. 22', 'Saturday, February 1, 2025', '2 articles, 119th Congress, first session', 'Open the full issue, PDF', 'Showing 2 of 2 articles', 'PRAYER', 'Page H1', 'MORNING-HOUR DEBATE'],
  tiles: [['240', 'Senate pages'], ['55', 'House pages']],
  last: 'MORNING-HOUR DEBATE',
};

const bound: RecordPageCase = {
  routes: {
    '/api/cg/bound-congressional-record/1947/3/17': {
      body: {
        boundCongressionalRecord: [
          {
            date: '1947-03-17',
            volumeNumber: 93,
            congress: '80',
            sessionNumber: 1,
            sections: [
              { name: 'Senate', startPage: '2102', endPage: '2137', text: [{ type: 'PDF', url: 'https://x.gov/s.pdf' }] },
              { name: 'House', startPage: '2137', endPage: '2166' },
            ],
          },
        ],
      },
    },
    '/api/cg/bound-congressional-record/1947/3/18': { body: { boundCongressionalRecord: [{ date: '1947-03-18' }] } },
  },
  words: ['Congressional Record, Volume 93', 'Monday, March 17, 1947', '80th Congress, first session', 'What the volume holds', '2102 to 2137', '36 pages', 'House of Representatives', '30 pages'],
  glance: ['Volume', '93', 'Congress', '80th', 'Session', 'First', 'Pages', '2102 to 2166'],
  last: 'Tuesday, March 18, 1947',
};

const crs: RecordPageCase = {
  routes: {
    '/api/cg/crsreport/R1': {
      body: {
        CRSReport: {
          id: 'R1',
          title: 'A report on reports',
          contentType: 'Reports',
          status: 'Active',
          publishDate: '2025-01-03T04:00:00Z',
          updateDate: '2025-02-04T04:00:00Z',
          version: 3,
          summary: '<p>What it found</p>',
          authors: [{ author: 'A. Writer' }],
          topics: [{ topic: 'Taxes' }],
          formats: [{ url: 'https://crs.gov/x.html', format: 'HTML' }],
          relatedMaterials: [{ congress: 119, type: 'HR', number: 1, title: 'A bill', URL: 'https://api.congress.gov/v3/bill/119/hr/1' }],
        },
      },
    },
    '/api/cg/crsreport': { body: { CRSReports: [{ id: 'R2', title: 'Another report', contentType: 'Reports', status: 'Active', publishDate: '2025-01-02' }] } },
  },
  words: ['CRS Report R1', 'A report on reports', 'Published January 3, 2025.', 'Read the report', 'What it found', 'Taxes', 'H.R. 1', 'A bill', 'Other reports', 'Another report'],
  glance: ['Number', 'R1', 'Published', 'January 3, 2025', 'Updated', 'February 4, 2025', 'Version', '3', 'Type', 'Report', 'Status', 'Active', 'Authors', 'A. Writer'],
  last: 'Another report',
};

const volume = { body: { dailyCongressionalRecord: [{ issueDate: '2025-02-01T05:00:00Z', issueNumber: 22 }] } };

const house: RecordPageCase = {
  routes: {
    '/api/cg/house-communication/119/ec/7': {
      body: {
        houseCommunication: {
          communicationType: { code: 'EC' },
          chamber: 'House',
          reportNature: 'A report on things',
          abstract: 'A letter about things.',
          submittingOfficial: 'Secretary',
          submittingAgency: 'Department of Things',
          congressionalRecordDate: '2025-02-01',
          legalAuthority: '5 U.S.C. 801',
          isRulemaking: 'True',
          committees: [committee],
          matchingRequirements: [{ number: 8070 }],
        },
      },
    },
    '/api/cg/daily-congressional-record/171': volume,
  },
  words: ['House communication EC-7', 'A report on things', 'From Department of Things. Received February 1, 2025. Rulemaking.', 'What it says', 'A letter about things.', 'Reporting requirement', 'Requirement 8070', 'All House communications'],
  glance: ['From', 'Secretary, Department of Things', 'Received', 'February 1, 2025', 'Referred to', 'Ways and Means Committee', 'Date referred', 'February 2, 2025', 'Chamber', 'House', 'Congress', '119th', 'Legal authority', '5 U.S.C. 801'],
  last: 'February 1 issue',
};

const senate: RecordPageCase = {
  routes: {
    '/api/cg/senate-communication/119/ec/7': {
      body: { senateCommunication: { communicationType: { code: 'EC' }, chamber: 'Senate', abstract: 'A communication about things.', congressionalRecordDate: '2025-02-01', committees: [committee] } },
    },
    '/api/cg/daily-congressional-record/171': volume,
  },
  words: ['Senate communication EC-7', 'Received February 1, 2025.', 'A communication about things.', 'All Senate communications'],
  glance: ['Received', 'February 1, 2025', 'Referred to', 'Ways and Means Committee', 'Date referred', 'February 2, 2025', 'Chamber', 'Senate', 'Congress', '119th'],
  last: 'February 1 issue',
};

const requirement: RecordPageCase = {
  routes: {
    '/api/cg/house-requirement/8070': {
      body: {
        houseRequirement: {
          nature: 'An annual report',
          activeRecord: true,
          submittingOfficial: 'Secretary',
          submittingAgency: 'Department of Things',
          parentAgency: 'Executive Office',
          frequency: 'Annually',
          legalAuthority: '5 U.S.C. 801',
          matchingCommunications: { count: 1 },
        },
      },
    },
    '/api/cg/house-requirement/8070/matching-communications': { body: { matchingCommunications: [{ number: 7, congress: 119, communicationType: { code: 'EC' } }], pagination: { count: 1 } } },
  },
  words: ['House requirement 8070', 'An annual report', '1 communication has been matched to it.', 'Matched communications', 'EC-7', 'All House communications'],
  glance: ['From', 'Secretary', 'Department of Things', 'Frequency', 'Annually', 'Legal authority', '5 U.S.C. 801', 'Status', 'Active', 'Parent agency', 'Executive Office'],
  last: 'EC-7',
};

export const recordPageCases = { daily, bound, crs, house, senate, requirement };
