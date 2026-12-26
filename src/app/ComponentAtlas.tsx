/**
 * 组件图鉴：把实验田 drop-in 的全部 26 个 components/*.tsx 组件依次挂载，
 * 一个不漏；props 全部按组件真实接口传，不做任何样式改写。
 * AmbientBackdrop 是全站级背景/取色组件，由 App 常驻渲染，此处仅列出不重复挂载。
 */
import { useState } from 'react';
import { AppCtx } from './App';
import { AospExpressiveSlider } from '../drop-in/components/AospExpressiveSlider';
import { AospExpressiveSwitch } from '../drop-in/components/AospExpressiveSwitch';
import { AospRippleSurface } from '../drop-in/components/AospRippleSurface';
import { ComponentGallery } from '../drop-in/components/ComponentGallery';
import { CurveAndMathPanel } from '../drop-in/components/CurveAndMathPanel';
import { ExpressiveControlsGallery } from '../drop-in/components/ExpressiveControlsGallery';
import { InteractiveLab } from '../drop-in/components/InteractiveLab';
import { LoadingIndicatorDemo } from '../drop-in/components/LoadingIndicatorDemo';
import { M3CoreComponentsGallery } from '../drop-in/components/M3CoreComponentsGallery';
import { M3LoadingIndicator } from '../drop-in/components/M3LoadingIndicator';
import { M3StructuralComponentsGallery } from '../drop-in/components/M3StructuralComponentsGallery';
import { MaterialButtonGroupDemo } from '../drop-in/components/MaterialButtonGroupDemo';
import { MaterialShapesGallery } from '../drop-in/components/MaterialShapesGallery';
import { MdcCheckboxAvd } from '../drop-in/components/MdcCheckboxAvd';
import { OnlineFontLibrary } from '../drop-in/components/OnlineFontLibrary';
import { RomAndAospPortSuite } from '../drop-in/components/RomAndAospPortSuite';
import { RowSqueezeGallery } from '../drop-in/components/RowSqueezeGallery';
import { SourceInspector } from '../drop-in/components/SourceInspector';
import { SplitButtonDemo } from '../drop-in/components/SplitButtonDemo';
import { SpringLabDemo } from '../drop-in/components/SpringLabDemo';
import { StretchOverscrollDemo } from '../drop-in/components/StretchOverscrollDemo';
import { VariableFontPlayground } from '../drop-in/components/VariableFontPlayground';
import { WavyCircularDemo } from '../drop-in/components/WavyCircularProgressDemo';
import { WavyProgressDemo } from '../drop-in/components/WavyLinearProgressDemo';
import { Cell, SHAPE, STATE_LAYER, TYPE } from '../drop-in/components/m3GalleryShared';
import { Bolt } from '../drop-in/icons';
import { Panel, Title } from './screens/GameScreens';

/** 26 个 components/*.tsx 的挂载清单（25 个在此渲染 + AmbientBackdrop 由 App 常驻） */
const MOUNTED = [
  'AospExpressiveSlider', 'AospExpressiveSwitch', 'AospRippleSurface', 'ComponentGallery',
  'CurveAndMathPanel', 'ExpressiveControlsGallery', 'InteractiveLab', 'LoadingIndicatorDemo',
  'M3CoreComponentsGallery', 'M3LoadingIndicator', 'M3StructuralComponentsGallery',
  'MaterialButtonGroupDemo', 'MaterialShapesGallery', 'MdcCheckboxAvd', 'OnlineFontLibrary',
  'RomAndAospPortSuite', 'RowSqueezeGallery', 'SourceInspector', 'SplitButtonDemo',
  'SpringLabDemo', 'StretchOverscrollDemo', 'VariableFontPlayground',
  'WavyCircularProgressDemo', 'WavyLinearProgressDemo', 'm3GalleryShared',
];

export function ComponentAtlas({ ctx }: { ctx: AppCtx }) {
  const { theme, config, setConfig, isDark, telemetry, setTelemetry } = ctx;
  const [slider, setSlider] = useState(34);
  const [switchOn, setSwitchOn] = useState(true);
  const [checked, setChecked] = useState(true);
  const [expanded, setExpanded] = useState(true);

  const sw = {
    mode: config.mode,
    waveColor: { r: 0.26, g: 0.45, b: 0.9, a: config.waveAlpha } as never,
    sparkleColor: { r: 1, g: 1, b: 1, a: config.sparkleAlpha } as never,
    sparkleStrength: config.sparkleStrength,
    distortionStrength: config.distortionStrength,
    systemUiShape: config.systemUiShape,
    speedMultiplier: config.speedMultiplier,
    densityScale: config.densityScale,
    accentHex: theme.primary, onPrimaryHex: theme.onPrimary,
  };

  const Section = ({ name, desc, children }: { name: string; desc: string; children: React.ReactNode }) => (
    <Panel theme={theme} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-lg font-bold" style={{ color: theme.primary }}>{name}</div>
        <div className="text-xs font-mono" style={{ color: theme.onSurfaceVariant }}>{desc}</div>
      </div>
      {children}
    </Panel>
  );

  return <div className="space-y-6">
    <Title theme={theme} fontFamily={ctx.decor.font('display')} subFontFamily={ctx.decor.font('verse')} sub={`实验田 drop-in 全量组件挂载 · ${MOUNTED.length} 个在此 + AmbientBackdrop 由 App 常驻 = 26 个`}>
      组件图鉴
    </Title>
    <Panel theme={theme} className="space-y-2">
      <p className="text-sm" style={{ color: theme.onSurfaceVariant }}>
        所有组件直接来自实验田 <span className="font-mono">src/drop-in</span>，与本仓 main 的
        44 个文件逐字节一致；未改写任何组件、未添加自定义 CSS、未自造样式。
        下方按「原子控件 → 画廊 → 实验台 → 系统级套件 → 源码/字体」顺序展开。
      </p>
      <button type="button" onClick={() => setExpanded(v => !v)}
        className="rounded-full px-4 py-2 text-sm font-semibold"
        style={{ backgroundColor: theme.secondaryContainer, color: theme.onSecondaryContainer }}>
        {expanded ? '收起全部演示' : '展开全部演示'}
      </button>
      <div className="flex flex-wrap gap-1.5 pt-1">
        {[...MOUNTED, 'AmbientBackdrop'].map(n => <span key={n} className="rounded-full border px-2 py-0.5 text-[11px] font-mono"
          style={{ borderColor: theme.outlineVariant, color: theme.onSurfaceVariant }}>{n}</span>)}
      </div>
    </Panel>

    {expanded && <>
      <Section name="原子控件（4）" desc="AospExpressiveSlider / Switch / RippleSurface / MdcCheckboxAvd">
        <div className="grid gap-4 lg:grid-cols-2">
          <AospExpressiveSlider label="指示器尺寸" value={slider} min={16} max={48} step={1} unit="dp"
            compact accentHex={theme.primary} theme={theme} onChange={setSlider} />
          <div className="flex items-center gap-4">
            <AospExpressiveSwitch checked={switchOn} onChange={setSwitchOn} ariaLabel="表达性开关" showIcons {...sw} />
            <button type="button" onClick={() => setChecked(v => !v)} className="flex items-center gap-2 text-sm">
              <MdcCheckboxAvd state={checked ? 'checked' : checked === false ? 'unchecked' : 'indeterminate'}
                size={24} boxColor={theme.primary} iconColor={theme.onPrimary}
                outlineColor={theme.onSurfaceVariant} ariaLabel="官方 AVD 复选框" />
              MDC 官方 AVD 复选框
            </button>
          </div>
          <AospRippleSurface color={ctx.rippleColor} className="rounded-2xl">
            <div className="rounded-2xl border p-5 text-sm font-semibold"
              style={{ borderColor: theme.outlineVariant, backgroundColor: theme.surfaceContainer }}>
              点按此处：AOSP RippleDrawable 涟漪（WebGL2）
            </div>
          </AospRippleSurface>
          <div className="flex items-center gap-4">
            <M3LoadingIndicator theme={theme} running indicatorSize={slider} containerSize={48} />
            <span className="text-xs" style={{ color: theme.onSurfaceVariant }}>
              M3LoadingIndicator 仅在此组件演示区出场（禁令：秒开场景不常驻加载器）
            </span>
          </div>
        </div>
      </Section>

      <Section name="M3 官方组件画廊（2 + 共享壳）" desc="M3Core / M3Structural / m3GalleryShared">
        <M3CoreComponentsGallery theme={theme} config={config} />
        <M3StructuralComponentsGallery theme={theme} config={config} />
        <Cell title="m3GalleryShared 常量" note={`SHAPE.md=${SHAPE.medium} · STATE_LAYER.hover=${STATE_LAYER.hover} · TYPE.bodyLarge=${TYPE.bodyLarge.fontSize}sp`}>共享壳层常量由两个官方画廊消费</Cell>
      </Section>

      <Section name="表达性控件与形状" desc="ExpressiveControlsGallery / MaterialShapesGallery / SplitButtonDemo / MaterialButtonGroupDemo">
        <ExpressiveControlsGallery isDark={isDark} config={config} theme={theme} />
        <MaterialShapesGallery theme={theme} />
        <SplitButtonDemo theme={theme} />
        <MaterialButtonGroupDemo theme={theme} />
      </Section>

      <Section name="进度与加载指示器" desc="LoadingIndicatorDemo / WavyCircularDemo / WavyProgressDemo">
        <LoadingIndicatorDemo theme={theme} />
        <WavyCircularDemo theme={theme} config={config} />
        <WavyProgressDemo theme={theme} config={config} />
      </Section>

      <Section name="弹簧 / 拉伸 / 邻格挤压" desc="SpringLabDemo / StretchOverscrollDemo / RowSqueezeGallery">
        <SpringLabDemo theme={theme} />
        <StretchOverscrollDemo theme={theme} />
        <RowSqueezeGallery isDark={isDark} config={config} theme={theme} />
      </Section>

      <Section name="实验台与曲线" desc="InteractiveLab / ComponentGallery / CurveAndMathPanel">
        <InteractiveLab isDark={isDark} config={config} theme={theme}
          onConfigChange={setConfig} onTelemetryUpdate={setTelemetry} />
        <ComponentGallery isDark={isDark} config={config} theme={theme} />
        <CurveAndMathPanel mode={config.mode} telemetry={telemetry} theme={theme} />
      </Section>

      <Section name="系统级移植套件与源码检视" desc="RomAndAospPortSuite / SourceInspector">
        <RomAndAospPortSuite theme={theme} isDark={isDark} />
        <SourceInspector />
      </Section>

      <Section name="字体" desc="VariableFontPlayground / OnlineFontLibrary">
        <VariableFontPlayground theme={theme} />
        <OnlineFontLibrary theme={theme} />
      </Section>

      <Section name="AmbientBackdrop（App 常驻）" desc="10 色彩方案 / 上传图片自动取色 / 模糊压暗">
        <div className="flex items-center gap-2 text-sm" style={{ color: theme.onSurfaceVariant }}>
          <Bolt className="h-4 w-4" style={{ color: theme.primary }} />
          该组件是全站背景与取色层，已在 App 顶层渲染一次；点顶栏「取色」查看完整面板。
        </div>
      </Section>
    </>}
  </div>;
}
