/* Buildless, responsive SVG charts. All marks retain source-driven drilldown. */
(function () {
  const palette = [
    'var(--av-series-blue, #2563eb)', 'var(--av-series-teal, #14b8a6)',
    'var(--av-series-violet, #8b5cf6)', 'var(--av-series-amber, #f59e0b)',
    'var(--av-series-rose, #f43f5e)', 'var(--av-series-slate, #64748b)'
  ];
  const format = n => n === null || n === undefined ? 'Unavailable' : Number(n).toLocaleString('en-GB', {
    maximumFractionDigits: 1
  });
  const valid = n => n !== null && n !== undefined && Number.isFinite(Number(n));
  function seriesPoint(series, x, y, size, color, props={}) {
    if (series.point==='square') return <rect {...props} x={x-size} y={y-size} width={2*size} height={2*size} fill={color}/>;
    if (series.point==='diamond') return <path {...props} d={`M${x} ${y-size} L${x+size} ${y} ${x} ${y+size} ${x-size} ${y} Z`} fill={color}/>;
    return <circle {...props} cx={x} cy={y} r={size} fill={color}/>;
  }
  function SeriesSymbol({series, color}) {
    return <svg className="av-series-symbol" viewBox="0 0 26 14" aria-hidden="true" focusable="false">
      {series.bar ? (series.signedColors ? <>
        <rect x="5" y="2" width="8" height="10" rx="2" fill="var(--ds-change-negative)"/>
        <rect x="14" y="2" width="8" height="10" rx="2" fill="var(--ds-change-positive)"/>
      </> : <rect x="5" y="2" width="16" height="10" rx="2" fill={series.barFill || color}
        stroke={series.barFill ? color : undefined} strokeWidth="1.5"/>) : series.marker
        ? <circle cx="13" cy="7" r="4" fill={color}/>
        : <><line x1="1" x2="25" y1="7" y2="7" stroke={color} strokeWidth="2.5" strokeDasharray={series.dash}/>
          {series.point && seriesPoint(series,13,7,3,color)}</>}
    </svg>;
  }
  function ChartHeading({
    title,
    subtitle,
    badge,
    tools,
    icon = 'trend'
  }) {
    return <div className="av-chart-heading flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-100 dark:border-[#18365d] gap-2 mb-3">
      <div>
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
          <span className="ds-chart-icon"><AnalyticsIcon name={icon} size={15}/></span>{title}
        </h3>
        {subtitle && <p className="text-[11px] text-slate-500 dark:text-[#adbed4] mt-0.5">{subtitle}</p>}
      </div>
      {tools || (badge && <span className="av-chart-badge text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-900/60 dark:text-[#80c6ff] border border-blue-200/60 dark:border-blue-800">{badge}</span>)}
    </div>;
  }
  function trendScale(data, series, {signed, stacked, round, intervals}) {
    if (signed) {
      const values = data.flatMap(row=>series.map(s=>row[s.key]).filter(valid));
      const high = Math.max(0,...values), low = Math.min(0,...values);
      const target = (high-low || 1)/intervals;
      const power = 10**Math.floor(Math.log10(target));
      const step = power*([1,2,2.5,5,10].find(n=>n*power>=target) || 10);
      const min = Math.floor(low/step)*step;
      const max = Math.max(min+step,Math.ceil(high/step)*step);
      return {min,max,ticks:Array.from({length:Math.round((max-min)/step)+1},(_,i)=>min+i*step)};
    }
    const upper = Math.max(1,...data.map(row=>stacked
      ? series.reduce((total,s)=>total+(valid(row[s.key]) ? Math.max(0,row[s.key]) : 0),0)
      : Math.max(0,...series.map(s=>valid(row[s.key]) ? row[s.key] : 0))))*1.12;
    const magnitude = Math.pow(10,Math.floor(Math.log10(upper/intervals)));
    const max = round ? Math.ceil(upper/(intervals*magnitude))*intervals*magnitude : upper;
    return {min:0,max,ticks:Array.from({length:intervals+1},(_,i)=>max*i/intervals)};
  }
  function Trend({
    title,
    subtitle,
    data = [],
    series = [],
    panels = [],
    unit = 'h',
    stacked = false,
    signed = false,
    selectedKey,
    actionLabel,
    tools,
    plotWidth,
    plotHeight,
    embedded = false,
    onClearSelection,
    onSelect
  }) {
    const [hidden, setHidden] = React.useState([]),
      [hover, setHover] = React.useState(null);
    const styledSeries = series.map((s,i)=>({...s,color:s.color || palette[i%palette.length]}));
    const shown = styledSeries.filter(s => !hidden.includes(s.key));
    const split = panels.length>0;
    const W = plotWidth || 900,
      L = 62,
      R = 18,
      plotW = W - L - R;
    const combo = series.some(item=>item.bar);
    const band = plotW / Math.max(1,data.length);
    let nextTop = 18;
    const specs = split ? panels : [{keys:series.map(s=>s.key),signed}];
    const scales = new Map();
    const plots = specs.map((panel,index)=>{
      const members = shown.filter(s=>panel.keys.includes(s.key));
      const scaleKey = panel.scale || index;
      if (!scales.has(scaleKey)) {
        const keys = specs.filter((p,i)=>(p.scale || i)===scaleKey).flatMap(p=>p.keys);
        const scaleSeries = shown.filter(s=>keys.includes(s.key));
        scales.set(scaleKey,trendScale(data,scaleSeries,{signed:panel.signed,stacked,
          round:split || combo,intervals:split ? 3 : 4}));
      }
      const {min,max,ticks} = scales.get(scaleKey);
      const top = nextTop + (split ? 16 : 0);
      const height = split ? (panel.height || 112) : (plotHeight || (tools ? 164 : 276))-56;
      nextTop = top + height + (split ? 24 : 0);
      const bars = members.filter(s=>s.bar);
      const barWidth = Math.min(54,band*.62) / Math.max(1,bars.length);
      return {...panel,members,top,height,ticks,y:value=>top+(max-value)/(max-min)*height,
        barMarkWidth:bars.length>1 ? barWidth*.88 : barWidth,
        barOffset:s=>(bars.indexOf(s)+.5-bars.length/2)*barWidth};
    });
    const H = nextTop + (split ? 14 : 38);
    const periodLayout = split || combo || !!plotWidth;
    const x = i => L + (periodLayout ? (i+.5)*band : data.length > 1 ? i / (data.length - 1) * plotW : plotW / 2);
    const gradient = 'av-' + title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const selectedIndex = hover ?? data.findIndex(row => row.key === selectedKey);
    const selected = data[selectedIndex];
    const seriesColor = (s,row) => s.signedColors && valid(row?.[s.key]) && row[s.key]!==0
      ? (row[s.key]<0?'var(--ds-change-negative)':'var(--ds-change-positive)') : s.color;
    const seriesValue = (s,row) => valid(row[s.key])
      ? (s.signedValue && row[s.key]>0 ? '+' : '')+format(s.absolute ? Math.abs(row[s.key]) : row[s.key])+' '+unit
      : 'Unavailable';
    const activate = (event, row) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect?.(row);
      }
    };
    return <section className={embedded ? 'av-chart ds-outlook-trend-chart' : 'analytics-panel av-chart bg-white dark:bg-[#0c1b31] p-4 rounded-xl border border-slate-200/80 dark:border-[#18365d] shadow-xs glow-card space-y-3'}>
      {embedded ? tools && <div className="ds-outlook-trend-periods">{tools}</div> :
        <ChartHeading title={title} subtitle={subtitle} tools={tools} badge={onSelect ? actionLabel || 'Click a week to drill down' : unit} />}
      {!data.length ? <div className="av-empty">No observations in this scope. Reset filters or inspect source coverage.</div> : <>
      <div className="av-legend" role="group" aria-label="Chart series">{styledSeries.map(s => <button type="button" key={s.key}
          aria-pressed={!hidden.includes(s.key)} onClick={() => setHidden(old => old.includes(s.key) ? old.filter(k => k !== s.key) : [...old, s.key])}>
          <SeriesSymbol series={s} color={s.color}/>{s.label}</button>)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="av-trend-svg" data-panels={split || undefined} role="group" aria-label={title}>
        <defs>{shown.filter(s=>!s.bar && !s.marker && s.fill!==false).map(s => <linearGradient key={s.key} id={gradient + s.key} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity={stacked ? 0.65 : 0.16} /><stop offset="100%" stopColor={s.color} stopOpacity={stacked ? 0.2 : 0.01} /></linearGradient>)}</defs>
        {plots.map(({label,scale,members,top,height,y,ticks,signed,barOffset,barMarkWidth},index)=><g key={label || index}
          data-panel={label} data-scale={scale} aria-hidden="true">
          {label && <text x="6" y={top-13} className="av-panel-label">{label} ({unit})</text>}
          {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={(split || signed) && t===0?'av-chart-zero':'av-chart-grid'} strokeDasharray={t ? '3 5' : undefined} /><text x={L - 10} y={y(t) + 4} textAnchor="end" className="av-axis">{format(t)}</text></g>)}
          {members.map((s, si) => {
            if (s.marker) return <g key={s.key}>{data.map((r,i)=>valid(r[s.key]) &&
              <circle key={r.key} className="av-trend-marker" cx={x(i)} cy={y(r[s.key])} r="4" fill={seriesColor(s,r)}/>)}</g>;
            if (s.bar) {
              return <g key={s.key}>{data.map((r,i)=>valid(r[s.key]) && <rect key={r.key}
                x={x(i)+barOffset(s)-barMarkWidth/2} y={Math.min(y(0),y(r[s.key]))-(s.signedValue && r[s.key]===0 ? 1 : 0)} width={barMarkWidth}
                height={s.signedValue && r[s.key]===0 ? 2 : signed ? Math.abs(y(0)-y(r[s.key])) : Math.max(0,y(0)-y(r[s.key]))}
                rx={Math.min(4,barMarkWidth/3)} fill={s.barFill || seriesColor(s,r)}
                stroke={s.barFill ? seriesColor(s,r) : undefined} strokeWidth={s.barFill ? Math.min(1.25,barMarkWidth*.3) : undefined}
                className="av-trend-bar" data-selected={r.key===selectedKey}/>)}</g>;
            }
            const lower = data.map(r => stacked ? members.slice(0, si).reduce((v, p) => v + (valid(r[p.key]) ? Math.max(0, r[p.key]) : 0), 0) : 0);
            const upper = data.map((r, i) => lower[i] + (valid(r[s.key]) ? (signed ? r[s.key] : Math.max(0,r[s.key])) : 0));
            const segments = [];
            let segment = [];
            data.forEach((r, i) => {
              if (valid(r[s.key])) segment.push(i);else if (segment.length) {
                segments.push(segment);
                segment = [];
              }
            });
            if (segment.length) segments.push(segment);
            return <g key={s.key}>{segments.map((indices, k) => {
                const line = indices.map((i, j) => `${j ? 'L' : 'M'} ${x(i)} ${y(upper[i])}`).join(' ');
                const fill = line + ' ' + indices.slice().reverse().map(i => `L ${x(i)} ${y(lower[i])}`).join(' ') + ' Z';
                return <g key={k}>{s.fill!==false && <path d={fill} fill={`url(#${gradient + s.key})`} />}<path className="av-trend-line" d={line} stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash} fill="none" strokeLinecap="round" strokeLinejoin="round" />{indices.length === 1 && seriesPoint(s,x(indices[0]),y(upper[indices[0]]),3,s.color,{className:'av-trend-single'})}</g>;
              })}</g>;
          })}
          {scale==='change' && members.length>0 && !data.some(row=>members.some(s=>valid(row[s.key]))) &&
            <text x={(L+W-R)/2} y={top+height/2} textAnchor="middle" className="av-axis">Change unavailable in this scope</text>}
        </g>)}
        {data.map((r, i) => <g key={r.key || i} tabIndex="0" role={onSelect ? 'button' : 'img'}
          className={periodLayout && onSelect ? 'av-period-mark' : undefined}
          aria-pressed={onSelect && selectedKey!==undefined ? r.key===selectedKey : undefined}
          aria-label={`${r.label || r.key}: ${shown.map(s => s.label + ' ' + seriesValue(s,r)).join(', ')}`} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => onSelect?.(r)} onKeyDown={e => activate(e, r)} style={{
            cursor: onSelect ? 'pointer' : 'crosshair'
          }}>
          {plots.map(({top,height})=><rect key={top} className="av-period-hit"
            x={periodLayout ? L+i*band : Math.max(L,x(i)-plotW/Math.max(2,data.length-1)/2)} y={top}
            width={periodLayout ? band : plotW/Math.max(1,data.length-1)} height={height} fill="transparent"/>)}
          {i % Math.max(1, Math.ceil(data.length / (plotWidth ? Math.max(2,Math.floor(plotW/65)) : 7))) === 0 && <text x={x(i)} y={H - 11} textAnchor="middle" className="av-axis">{r.label || r.key}</text>}
        </g>)}
        {selected && <g pointerEvents="none" aria-hidden="true">{plots.map(({top,height,members,y,barOffset})=><g key={top}>
          <line x1={x(selectedIndex)} x2={x(selectedIndex)} y1={top} y2={top+height} className="av-chart-guide" strokeDasharray="4 4"/>
          {members.map((s,i)=>!s.marker && valid(selected[s.key]) && seriesPoint(s,
            x(selectedIndex)+(s.bar ? barOffset(s) : 0),y((stacked ? members.slice(0,i).reduce((v,p)=>v+(selected[p.key] || 0),0) : 0)+selected[s.key]),
            4.5,seriesColor(s,selected),{key:s.key,className:'av-chart-point',strokeWidth:2}))}
        </g>)}</g>}
      </svg>
      <div className="av-chart-readout" aria-live="polite">{(selected || !tools) && <strong>{(periodLayout ? selected?.label : selected?.key) || (periodLayout ? 'Period details' : 'Explore the trajectory')}</strong>}{selected ? shown.map(s => <span key={s.key}>
          <SeriesSymbol series={s.signedColors && valid(selected[s.key]) ? {...s,signedColors:false} : s} color={seriesColor(s,selected)}/>
          {s.label}: <b>{seriesValue(s,selected)}</b></span>) : <span>{actionLabel || (plotWidth && !combo ? 'Select a period for its breakdown.' : combo ? 'Select a period to focus the plan table.' : 'Hover or focus a week for values. '+(onSelect ? 'Select it to focus the investigation.' : ''))}</span>}
        {selectedKey && onClearSelection && <button type="button" className="ds-issues" onClick={onClearSelection}>Show all periods</button>}
      </div>
      </>}
    </section>;
  }
  function Donut({
    title,
    subtitle,
    segments = [],
    center,
    caption,
    onSelect
  }) {
    const [active, setActive] = React.useState(null);
    const total = segments.reduce((v, s) => v + Math.max(0, s.value || 0), 0),
      radius = 71,
      circumference = 2 * Math.PI * radius;
    let offset = 0;
    return <section className="analytics-panel av-chart bg-white dark:bg-[#0c1b31] p-4 rounded-xl border border-slate-200/80 dark:border-[#18365d] shadow-xs glow-card space-y-3"><ChartHeading title={title} subtitle={subtitle} /><div className="av-donut-layout"><div className="av-donut-graphic"><svg viewBox="0 0 190 190" role="group" aria-label={title}><circle cx="95" cy="95" r={radius} fill="none" stroke="#eef2f7" strokeWidth="17" />{segments.map((s, i) => {
              const length = total ? s.value / total * circumference : 0,
                start = offset;
              offset += length;
              return <circle key={s.name} cx="95" cy="95" r={radius} fill="none" stroke={s.color || palette[i]} strokeWidth={active === i ? 22 : 17} strokeDasharray={`${Math.max(0, length - 2)} ${circumference}`} strokeDashoffset={-start} transform="rotate(-90 95 95)" tabIndex={total ? 0 : undefined} role="button" aria-label={`${s.name}: ${format(s.value)}, ${total ? format(s.value / total * 100) : 0}%`} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => onSelect?.(s)} onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect?.(s);
                }
              }} className="av-donut-segment" />;
            })}<text x="95" y="94" textAnchor="middle" className="av-donut-value">{active === null ? center : total ? format(segments[active].value / total * 100) + '%' : '—'}</text><text x="95" y="114" textAnchor="middle" className="av-axis">{active === null ? caption : 'of visible total'}</text></svg></div><div className="av-donut-legend">{segments.map((s, i) => <button key={s.name} onClick={() => onSelect?.(s)} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}><i style={{
              background: s.color || palette[i]
            }} /><span>{s.name}<small>{total ? format(s.value / total * 100) : 0}% of total</small></span><b>{format(s.value)}</b></button>)}</div></div></section>;
  }
  function Bars({
    title,
    subtitle,
    rows = [],
    unit = 'h',
    onSelect,
    showDrilldown = false,
    selectedKey,
    emptyText = 'No values in this scope.',
    diverging = false
  }) {
    const max = Math.max(1, ...rows.filter(r => valid(r.value)).map(r => Math.abs(r.value)));
    return <section className="analytics-panel av-chart bg-white dark:bg-[#0c1b31] p-4 rounded-xl border border-slate-200/80 dark:border-[#18365d] shadow-xs glow-card space-y-3"><ChartHeading title={title} subtitle={subtitle} badge={onSelect ? 'Select to investigate' : unit} /><div className="av-bars">{rows.map((r, i) => <button key={r.name} onClick={() => onSelect?.(r)} disabled={!onSelect}
      aria-pressed={selectedKey===undefined ? undefined : r.key===selectedKey} className="av-bar-row"><span className="av-bar-label">{r.name}</span><span className={`av-bar-track ${diverging ? 'av-diverging' : ''}`}>{diverging && <span className="av-zero" />}<span className="av-bar-fill" style={{
              width: valid(r.value) ? `${Math.abs(r.value) / max * (diverging ? 49 : 100)}%` : '0%',
              left: diverging ? r.value < 0 ? `${50 - Math.abs(r.value) / max * 49}%` : '50%' : '0',
              background: r.color || (r.value < 0 ? palette[4] : palette[i % palette.length])
            }} /></span><b className={showDrilldown && onSelect ? 'av-bar-end' : undefined}>
              {valid(r.value) ? `${showDrilldown && diverging && r.value>0 ? '+' : ''}${format(r.value)} ${unit}` : 'Unavailable'}
              {showDrilldown && onSelect && <AnalyticsIcon name="chevron" size={12}/>}
            </b></button>)}{!rows.length && <div className="av-empty">{emptyText}</div>}</div></section>;
  }
  function Heatmap({
    title,
    subtitle,
    rows = [],
    comparison = false,
    onSelect
  }) {
    const [hover, setHover] = React.useState(null);
    const weeks = [...new Set(rows.map(r => r.week))].sort(),
      groups = [...new Set(rows.map(r => r.region + ' / ' + r.skill))].sort();
    const index = new Map(rows.map(r => [r.region + ' / ' + r.skill + '|' + r.week, r]));
    const max = Math.max(1, ...rows.filter(r => valid(r.gap)).map(r => Math.abs(r.gap)));
    const describe = row => {
      const values = row?.comparison || {};
      const hours = value=>valid(value) ? format(value)+' h' : 'Unavailable';
      return `Selected plan ${hours(values.selected)} · Baseline ${hours(values.baseline)} · Change ${values.change>0 ? '+' : ''}${hours(values.change)}`;
    };
    return <section className="analytics-panel av-chart bg-white dark:bg-[#0c1b31] p-4 rounded-xl border border-slate-200/80 dark:border-[#18365d] shadow-xs glow-card space-y-3"><ChartHeading title={title} subtitle={subtitle} badge="Select a cell to focus" /><div className="av-heat-legend" role="group" aria-label="Heatmap colour key"><span><i data-tone="short" />{comparison?'− Worse gap':'− Shortfall'}</span><span><i data-tone="surplus" />{comparison?'+ Better gap':'+ Surplus'}</span>{comparison && <span><i data-tone="unchanged" />0 No change</span>}<span><i className="av-missing" />Unavailable evidence</span></div>{!rows.length ? <div className="av-empty">No pressure observations in this scope.</div> : <div className="av-heat-scroll"><div className="av-heat-grid" style={{
          gridTemplateColumns: `110px repeat(${weeks.length}, minmax(29px,1fr))`
        }}><span className="av-heat-label">Region / skill</span>{weeks.map(w => <span key={w} className="av-heat-week">{w.slice(5)}</span>)}{groups.map(g => <React.Fragment key={g}><span className="av-heat-label">{g}</span>{weeks.map(w => {
              const r = index.get(g + '|' + w),
                known = valid(r?.gap),
                negative = known && r.gap < 0,
                strength = known ? 15 + Math.sqrt(Math.abs(r.gap) / max) * 75 : 0;
              const unchanged = comparison && known && Math.abs(r.gap)<1e-8;
              const reading = comparison ? describe(r) : known ? format(r.gap) + ' hours buffer' : 'unavailable evidence';
              return <button key={w} className={known ? 'av-heat-cell' : 'av-heat-cell av-missing'}
                data-tone={unchanged ? 'unchanged' : known ? (negative ? 'short' : 'surplus') : undefined}
                style={known && !unchanged ? {'--av-heat-strength': strength+'%'} : undefined} onMouseEnter={() => setHover(r || {
                region: g,
                week: w,
                gap: null
              })} onMouseLeave={() => setHover(null)} onFocus={() => setHover(r || {
                region: g,
                week: w,
                gap: null
              })} onBlur={() => setHover(null)} onClick={() => r && onSelect?.(r)} aria-label={`${g}, ${w}: ${reading}`}
                title={`${g} · ${w} · ${reading}`} disabled={!r}>{unchanged ? '0' : known ? negative ? '−' : '+' : '·'}</button>;
            })}</React.Fragment>)}</div></div>}<div className="av-chart-readout" aria-live="polite"><strong>{hover ? `${hover.region} ${hover.skill || ''} · ${hover.week}` : 'Find a pressure pocket'}</strong><span>{hover ? comparison ? describe(hover) : hover.gap === null ? 'This cell has insufficient evidence for a buffer calculation.' : `${format(hover.gap)} h buffer · ${format(hover.coverage)}% matched-scope coverage` : comparison ? 'Hover or focus a cell to see both plan values and the change.' : 'Color intensity is relative to the largest visible buffer; grey cells are never treated as zero.'}</span></div></section>;
  }
  function Waterfall({
    title,
    subtitle,
    steps = [],
    legend,
    onSelect,
    unit = 'h'
  }) {
    let running = 0;
    const bars = steps.map(s => {
      const start = s.total ? 0 : running,
        end = s.total ? s.value : running + s.value;
      running = end;
      return {
        ...s,
        start,
        end
      };
    });
    const values = bars.flatMap(s => [s.start, s.end]),
      low = Math.min(0, ...values),
      high = Math.max(1, ...values),
      span = high - low || 1;
    const W = 900,
      H = 286,
      L = 60,
      T = 24,
      B = 66,
      plotH = H - T - B,
      barW = Math.min(85, 740 / Math.max(1, bars.length)),
      stepW = 810 / Math.max(1, bars.length),
      y = v => T + (high - v) / span * plotH;
    const unchanged = bars.length > 1 && steps.filter(s => !s.total).every(s => valid(s.value) && Math.abs(s.value) < 1e-9) && Math.abs(bars[0].value - bars[bars.length - 1].value) < 1e-9;
    return <section className="analytics-panel av-chart bg-white dark:bg-[#0c1b31] p-4 rounded-xl border border-slate-200/80 dark:border-[#18365d] shadow-xs glow-card space-y-3"><ChartHeading title={title} subtitle={subtitle} badge={unit} />{unchanged ? <div className="av-no-change"><span className="av-no-change-icon">=</span><div><strong>No change across comparable scope</strong><p>Every displayed contribution is zero.</p></div><b>{format(bars[0].value)} {unit}</b></div> : !bars.length ? <div className="av-empty">No comparable contribution data.</div> : <>
      {legend?.length>0 && <div className="av-waterfall-legend ds-visual-key" role="group" aria-label="Waterfall bar key">
        {legend.map(({label,color})=><span key={label}><i aria-hidden="true" style={{background:color}}/>{label}</span>)}
      </div>}
      <svg className="av-waterfall-svg" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={title}><line x1={L} x2={W - 15} y1={y(0)} y2={y(0)} stroke="#cbd5e1" />{bars.map((s, i) => {
          const x = L + i * stepW + (stepW - barW) / 2;
          return <g key={s.name} role={onSelect ? 'button' : 'img'} tabIndex="0" aria-label={`${s.name}: ${format(s.value)} ${unit}`} onClick={() => onSelect?.(s)} onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect?.(s);
            }
          }} className="av-waterfall-mark"><title>{s.name + ': ' + format(s.value) + ' ' + unit}</title>{i < bars.length - 1 && <line x1={x + barW} x2={x + stepW} y1={y(s.end)} y2={y(s.end)} stroke="#94a3b8" strokeDasharray="3 4" />}<rect x={x} y={Math.min(y(s.start), y(s.end))} width={barW} height={Math.max(2, Math.abs(y(s.start) - y(s.end)))} rx="5" fill={s.color || (s.total ? 'var(--av-series-blue, #1d4ed8)' : s.value < 0 ? palette[4] : palette[1])} /><text x={x + barW / 2} y={Math.max(14, Math.min(y(s.start), y(s.end)) - 8)} textAnchor="middle" className="av-value">{s.total ? '' : s.value > 0 ? '+' : ''}{format(s.value)}</text><text x={x + barW / 2} y={H - B + 22} textAnchor="middle" className="av-axis">{s.name.split(' ').slice(0, 2).join(' ')}<tspan x={x + barW / 2} dy="15">{s.name.split(' ').slice(2).join(' ')}</tspan></text></g>;
        })}</svg></>}</section>;
  }
  window.AnalyticsViz = {
    Trend,
    Donut,
    Bars,
    Heatmap,
    Waterfall,
    palette
  };
})();
