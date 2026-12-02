import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { Key } from 'react-aria-components';
import { Card } from './Card';
import { Tab, TabList, TabPanel, Tabs } from './Tabs';

const meta = {
  title: 'Interactive/Tabs',
  component: Tabs,
  parameters: {
    docs: {
      description: {
        component:
          'React Aria `Tabs`; replaces `.tabs`. **Keyboard:** Tab focuses the selected tab, ←/→ move between tabs and select them, Home/End jump to the ends, Tab again moves into the panel. Control `selectedKey` from state or the URL; only the selected `TabPanel` renders.',
      },
    },
  },
} satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

function Demo({ disabled = [] as string[] }) {
  const [tab, setTab] = useState<Key>('actions');
  return (
    <Card className="max-w-xl">
      <Tabs selectedKey={tab} onSelectionChange={setTab} disabledKeys={disabled}>
        <TabList aria-label="Bill">
          <Tab id="actions" count={82}>
            Actions
          </Tab>
          <Tab id="cosponsors" count={4}>
            Cosponsors
          </Tab>
          <Tab id="votes">Votes</Tab>
          <Tab id="summary">Summary</Tab>
        </TabList>
        {['actions', 'cosponsors', 'votes', 'summary'].map((k) => (
          <TabPanel key={k} id={k} className="px-4.5 py-4">
            The {k} panel.
          </TabPanel>
        ))}
      </Tabs>
    </Card>
  );
}

export const Default: Story = { render: () => <Demo /> };
export const DisabledTab: Story = { render: () => <Demo disabled={['votes']} /> };
