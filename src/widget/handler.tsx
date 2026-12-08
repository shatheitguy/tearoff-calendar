// Runs headless when Android asks for a widget update (added, resized, every 30 min, or tapped).
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { PRAYER_WIDGET, renderPrayerWidget } from './PrayerWidget';

export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetInfo.widgetName !== PRAYER_WIDGET || widgetAction === 'WIDGET_DELETED') return;
  renderWidget(await renderPrayerWidget(widgetInfo));
}
