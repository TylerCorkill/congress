import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { partyMapScene } from '@congress/core/charts/viz';
import { SceneView } from './draw';
import { ChartTipLayer, hideChartTip } from './tip';

describe('the party map on a phone', () => {
  afterEach(async () => {
    await act(() => hideChartTip());
  });

  test('a tap in a crowded corner opens a vote', async () => {
    // Forty votes both parties backed, a percent apart, in the top right corner.
    const points = Array.from({ length: 40 }, (_, i) => ({ d: 1 - (i % 5) / 100, r: 1 - Math.floor(i / 5) / 100, passed: true, tip: [{ text: `vote ${i}` }, { hint: 'Click to open' }] }));
    const scene = partyMapScene({ points }, 340);
    const onPick = jest.fn();
    await render(
      <ChartTipLayer>
        <View testID="wrap">
          <SceneView scene={scene} onPick={onPick} />
        </View>
      </ChartTipLayer>,
    );
    const corner = { locationX: 330, locationY: 36, pageX: 330, pageY: 236 };
    await fireEvent.press(screen.getByTestId('wrap').children[0] as never, { nativeEvent: corner });
    await fireEvent.press(screen.getByText('Open →'));
    // The dot under the finger: both parties at 100%.
    expect(onPick).toHaveBeenCalledWith(0);
  });
});
