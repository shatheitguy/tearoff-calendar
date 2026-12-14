// Runs headless when Android asks for a widget update (added, resized, every 30 min, or tapped).
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { PRAYER_WIDGET, renderPrayerWidget } from './PrayerWidget';
import { MONTH_WIDGET, renderMonthWidget } from './MonthWidget';

export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  if (widgetInfo.widgetName === PRAYER_WIDGET) renderWidget(await renderPrayerWidget(widgetInfo));
  else if (widgetInfo.widgetName === MONTH_WIDGET) renderWidget(await renderMonthWidget(widgetInfo));
}
