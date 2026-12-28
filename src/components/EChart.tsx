import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, MapChart } from 'echarts/charts';
import {
  GridComponent, TooltipComponent, LegendComponent, TitleComponent, GraphicComponent,
  MarkPointComponent, MarkLineComponent, VisualMapComponent, DatasetComponent, TransformComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { LabelLayout } from 'echarts/features';

echarts.use([
  BarChart, LineChart, PieChart, MapChart,
  GridComponent, TooltipComponent, LegendComponent, TitleComponent, GraphicComponent,
  MarkPointComponent, MarkLineComponent, VisualMapComponent, DatasetComponent, TransformComponent,
  LabelLayout, CanvasRenderer,
]);

export { echarts };

interface Props {
  option: any;
  height?: number | string;
  onInit?: (inst: any) => void;
  className?: string;
  ariaLabel?: string;
  notMerge?: boolean;
}

export default function EChart({ option, height = 320, onInit, className, ariaLabel, notMerge = true }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const instRef = useRef<any>(null);
  const onInitRef = useRef(onInit);
  onInitRef.current = onInit;

  useEffect(() => {
    if (!ref.current) return;
    const inst = echarts.init(ref.current, undefined, { renderer: 'canvas' });
    instRef.current = inst;
    // test hook: lets Playwright inspect the rendered option/pixel layout (not used by the app)
    (ref.current as any).__chart = inst;
    onInitRef.current?.(inst);
    const ro = new ResizeObserver(() => {
      try { inst.resize(); } catch { /* ignore */ }
    });
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      inst.dispose();
      instRef.current = null;
      if (ref.current) delete (ref.current as any).__chart;
    };
  }, []);

  useEffect(() => {
    const inst = instRef.current;
    if (!inst) return;
    const id = requestAnimationFrame(() => {
      try { inst.setOption(option, { notMerge, lazyUpdate: false }); } catch (e) { console.error('chart option error', e); }
    });
    return () => cancelAnimationFrame(id);
  }, [option, notMerge]);

  return (
    <div
      ref={ref}
      className={className}
      role="img"
      aria-label={ariaLabel}
      style={{ width: '100%', height: typeof height === 'number' ? `${height}px` : height, minHeight: 160 }}
    />
  );
}
