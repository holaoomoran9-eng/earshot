import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TabBar } from '../src/ui/radio/TabBar';
import { strings } from '../src/ui/strings';

const mockNavigate = jest.fn();
let mockPath = '/';
jest.mock('expo-router', () => ({
  useRouter: () => ({ navigate: mockNavigate }),
  usePathname: () => mockPath,
}));

const inset = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

describe('TabBar', () => {
  it('marks the current tab and navigates with the router', async () => {
    mockPath = '/';
    await render(
      <SafeAreaProvider initialMetrics={inset}>
        <TabBar />
      </SafeAreaProvider>,
    );
    expect(screen.getByLabelText(strings.tabs.dialA11y)).toBeSelected();
    await fireEvent.press(screen.getByLabelText(strings.tabs.echoesA11y));
    expect(mockNavigate).toHaveBeenCalledWith('/echoes');
  });
});
