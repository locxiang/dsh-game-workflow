/** Mission Control layout layer: graphical hero, funnel, compact cards and icon-entry folds. */

export const MISSION_CSS = `
/* ---- Shell & compact header ---- */
.gwp-root { padding: 14px 14px 28px; }
.gwp-head { align-items: center; gap: 6px; margin-bottom: 10px; padding: 0 2px; }
.gwp-head-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.gwp-head-tags { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.gwp-eyebrow {
  margin: 0; padding: 0; border: 0; border-radius: 0; background: none; width: auto;
  color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 720; letter-spacing: .1em; line-height: 1.5;
}
.gwp-eyebrow .gw-icon { width: 10px; height: 10px; color: var(--gwp-violet); }
.gwp-stu-badge.is-mode { padding: 1px 6px; font-size: 9px; line-height: 1.5; gap: 3px; }
.gwp-stu-badge.is-mode .gw-icon { width: 9px; height: 9px; }
.gwp-title { margin: 0; font-size: 18px; line-height: 1.28; font-weight: 780; letter-spacing: -.025em; overflow-wrap: anywhere; }
.gwp-sync { padding: 2px 6px; font-size: 9px; gap: 4px; }
.gwp-head .gwp-iconbtn { width: 27px; height: 27px; border-radius: 9px; }

/* ---- Mission hero: ring + brief + connected route ---- */
.gwp-now {
  display: flex; flex-direction: column; gap: 10px;
  margin: 0; padding: 13px 13px 11px; border-radius: 18px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, var(--dsw-alias-border-l1));
  background:
    radial-gradient(120% 90% at 100% 0%, color-mix(in srgb, var(--gwp-cyan) 13%, transparent), transparent 62%),
    linear-gradient(140deg, color-mix(in srgb, var(--gwp-violet) 18%, var(--dsw-alias-bg-layer-1)) 0%, var(--dsw-alias-bg-layer-1) 52%, color-mix(in srgb, var(--gwp-cyan) 7%, var(--dsw-alias-bg-layer-1)) 100%);
  box-shadow: 0 16px 34px -30px color-mix(in srgb, var(--gwp-violet) 78%, transparent), inset 0 1px 0 color-mix(in srgb, #fff 18%, transparent);
  overflow: hidden;
}
.gwp-now::before { opacity: .18; }
.gwp-now[data-index]::after { display: none; content: none; }
.gwp-hero-main { display: flex; align-items: center; gap: 13px; min-width: 0; }
.gwp-hero-ring { position: relative; flex: none; width: 96px; height: 96px; display: grid; place-items: center; }
.gwp-ring-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.gwp-ring-track { fill: none; stroke: color-mix(in srgb, var(--dsw-alias-border-l2) 72%, transparent); stroke-width: 8.5; }
.gwp-ring-fill { fill: none; stroke: url(#gwp-ring-grad); stroke-width: 8.5; transition: stroke-dasharray .5s ease; filter: drop-shadow(0 0 4px color-mix(in srgb, var(--gwp-violet) 45%, transparent)); }
.gwp-ring-center { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; gap: 1px; line-height: 1.05; }
.gwp-ring-center b { font-size: 22px; font-weight: 820; letter-spacing: -.045em; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-primary); }
.gwp-ring-center span { color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-weight: 620; letter-spacing: .02em; white-space: nowrap; }
.gwp-now.is-done .gwp-ring-fill { filter: drop-shadow(0 0 5px color-mix(in srgb, var(--gwp-mint) 48%, transparent)); }
.gwp-hero-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
.gwp-hero-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 5px; min-width: 0; }
.gwp-step { display: inline-flex; align-items: center; gap: 3px; padding: 2px 7px; border-radius: 99px; font-size: 9px; line-height: 1.5; font-weight: 760; letter-spacing: .01em; color: #fff; background: linear-gradient(135deg, #5144cf, #7a5be4); box-shadow: 0 5px 12px -8px rgba(83, 65, 208, .74); white-space: nowrap; }
.gwp-step.is-done { background: linear-gradient(135deg, var(--gwp-mint), #3cc9a8); color: #06281f; }
.gwp-phase { padding: 2px 7px; border-radius: 99px; font-size: 9px; line-height: 1.5; font-weight: 600; color: var(--dsw-alias-label-secondary); border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 48%, transparent); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.gwp-hero-donechip { display: inline-flex; align-items: center; gap: 2px; color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.5; font-weight: 620; white-space: nowrap; }
.gwp-hero-donechip .gw-icon { color: var(--gwp-mint); }
.gwp-now-title { margin: 0; font-size: 19px; line-height: 1.32; font-weight: 790; letter-spacing: -.025em; overflow-wrap: anywhere; }
.gwp-now-summary { margin: 0; max-width: none; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.6; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.gwp-hero-more { margin-top: 1px; font-size: 9.5px; color: var(--dsw-alias-label-secondary); }
.gwp-hero-more > summary { display: inline-flex; align-items: center; gap: 3px; cursor: pointer; list-style: none; padding: 1px 0; font-weight: 600; }
.gwp-hero-more > summary::-webkit-details-marker { display: none; }
.gwp-hero-more[open] > summary .gwp-chevron { transform: rotate(90deg); }
.gwp-hero-more p { margin: 4px 0 0; font-size: 11px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

.gwp-track { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); align-items: start; gap: 2px; margin: 2px 0 0; padding: 0 0 2px; list-style: none; }
.gwp-track-item { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; margin: 0; padding: 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 600; line-height: 1.35; }
.gwp-track-item::before {
  content: ''; position: absolute; top: 11px; left: calc(-50% + 14px); right: calc(50% + 14px);
  width: auto; height: 2px; border: 0; border-top: 2px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 85%, transparent);
  background: none; z-index: 0;
}
.gwp-track-item:first-child::before { display: none; }
.gwp-track-item.is-passed::before, .gwp-track-item.is-current::before {
  border-top: 0; height: 2px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--gwp-mint) 72%, var(--gwp-cyan)), var(--gwp-violet));
}
.gwp-track-dot {
  position: relative; z-index: 1; display: flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--dsw-alias-border-l2) 88%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 86%, transparent); color: var(--dsw-alias-label-secondary);
  font-size: 9px; font-weight: 750; line-height: 1; font-variant-numeric: tabular-nums;
}
.gwp-track-item.is-passed .gwp-track-dot {
  border-color: transparent; color: #fff;
  background: linear-gradient(135deg, var(--gwp-mint), #43d2b2);
  box-shadow: 0 4px 10px -6px color-mix(in srgb, var(--gwp-mint) 72%, transparent);
}
.gwp-track-item.is-current .gwp-track-dot {
  border-color: transparent; color: #fff;
  background: linear-gradient(135deg, #5144cf, #8a72f5);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--gwp-violet) 22%, transparent), 0 6px 14px -8px rgba(83, 65, 208, .8);
  animation: gwp-track-pulse 2.4s ease-in-out infinite;
}
.gwp-track-item.is-future .gwp-track-dot { opacity: .82; }
.gwp-track-label { display: block; width: 100%; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9px; line-height: 1.4; }
.gwp-track-item.is-passed .gwp-track-label { color: var(--dsw-alias-label-secondary); }
.gwp-track-item.is-current .gwp-track-label { color: var(--dsw-alias-label-primary); font-weight: 720; }
.gwp-track-item.is-future .gwp-track-label { color: color-mix(in srgb, var(--dsw-alias-label-secondary) 78%, transparent); }
@keyframes gwp-track-pulse {
  0%, 100% { box-shadow: 0 0 0 3px color-mix(in srgb, var(--gwp-violet) 18%, transparent), 0 6px 14px -8px rgba(83, 65, 208, .8); }
  50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--gwp-violet) 8%, transparent), 0 6px 14px -8px rgba(83, 65, 208, .8); }
}
.gwp-route { margin-top: 0; padding-top: 0; border-top: 0; font-size: 10px; }
.gwp-route > summary { display: inline-flex; align-items: center; gap: 3px; width: fit-content; padding: 2px 7px 2px 5px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 48%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 600; cursor: pointer; list-style: none; }
.gwp-route > summary::-webkit-details-marker { display: none; }
.gwp-route[open] > summary .gwp-chevron { transform: rotate(90deg); }
.gwp-route-list { display: grid; gap: 5px; margin-top: 7px; padding: 8px; max-height: 220px; overflow-y: auto; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 74%, transparent); border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 66%, transparent); scrollbar-width: thin; }
.gwp-route-row { display: flex; align-items: flex-start; gap: 7px; min-width: 0; padding: 0; border: 0; background: none; font-size: 10.5px; line-height: 1.55; }
.gwp-route-mark { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; margin-top: 1px; border-radius: 50%; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 700; }
.gwp-route-row.is-passed .gwp-route-mark { border-color: transparent; background: color-mix(in srgb, var(--gwp-mint) 22%, var(--dsw-alias-bg-base)); color: var(--gwp-mint); }
.gwp-route-row.is-current .gwp-route-mark { border-color: transparent; background: linear-gradient(135deg, #5144cf, #7a5be4); color: #fff; }
.gwp-route-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.gwp-route-name { font-size: 11px; font-weight: 640; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.gwp-route-current { display: inline-flex; width: fit-content; padding: 0 5px; border-radius: 99px; background: color-mix(in srgb, var(--gwp-violet) 14%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-violet) 82%, var(--dsw-alias-label-primary)); font-size: 8.5px; font-weight: 700; }
.gwp-route-desc { color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }

/* ---- Generic compact cards & current action ---- */
.gwp-card { margin-top: 10px; padding: 12px; border-radius: 16px; }
.gwp-act { position: relative; overflow: hidden; }
.gwp-act-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; min-width: 0; }
.gwp-act-ico { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 27px; height: 27px; border-radius: 9px; color: #fff; background: linear-gradient(135deg, #5144cf, #7a5be4); box-shadow: 0 6px 14px -9px rgba(83, 65, 208, .8); }
.gwp-card.is-ai .gwp-act-ico { background: linear-gradient(135deg, #d98b1e, #f3b253); color: #2b1703; box-shadow: 0 6px 14px -9px rgba(211, 140, 32, .8); }
.gwp-card.is-act-done .gwp-act-ico { background: linear-gradient(135deg, var(--gwp-mint), #43d2b2); box-shadow: 0 6px 14px -9px color-mix(in srgb, var(--gwp-mint) 78%, transparent); }
.gwp-act-kicker { display: flex; flex-direction: column; gap: 1px; min-width: 0; font-size: 9px; line-height: 1.4; font-weight: 720; letter-spacing: .07em; color: var(--dsw-alias-label-secondary); }
.gwp-act-kicker b { font-size: 10px; font-weight: 720; letter-spacing: .02em; color: var(--dsw-alias-label-primary); }
.gwp-card-title { margin: 0; font-size: 15.5px; line-height: 1.34; font-weight: 780; letter-spacing: -.018em; overflow-wrap: anywhere; }
.gwp-card-text { margin: 3px 0 0; font-size: 11.5px; line-height: 1.62; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.gwp-action-row { margin-top: 9px; gap: 6px; }
.gwp-actionbtn { min-height: 34px; padding: 6px 11px; border-radius: 10px; font-size: 11.5px; line-height: 1.3; font-weight: 680; }
.gwp-action-note { margin-top: 6px; font-size: 9.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.gwp-tip { margin-top: 7px; font-size: 10.5px; line-height: 1.55; }
.gwp-notice { margin-top: 8px; padding: 7px 9px; border-radius: 9px; font-size: 11px; line-height: 1.55; }
.gwp-wo-review { margin-top: 8px; padding: 9px 9px 10px; border-radius: 11px; }
.gwp-wo-review .gwp-rev-hint { font-size: 10px; line-height: 1.55; }
.gwp-wo-review .gwp-rev-head { font-size: 11px; }
.gwp-rev-row { gap: 6px; }
.gwp-rev-form { margin-top: 7px; }

/* ---- Folds: icon entries ---- */
.gwp-folds { display: flex; flex-direction: column; gap: 5px; margin-top: 10px; }
.gwp-folds .gwp-fold-card { margin-top: 0; padding: 0; border-radius: 11px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 86%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 76%, transparent); box-shadow: none; overflow: hidden; }
.gwp-folds .gwp-fold-summary { gap: 7px; padding: 7px 9px; }
.gwp-folds .gwp-fold-icon { width: 23px; height: 23px; border-radius: 7px; flex: none; }
.gwp-folds .gwp-fold-icon .gw-icon { width: 11px; height: 11px; }
.gwp-folds .gwp-fold-title { font-size: 11px; line-height: 1.4; font-weight: 620; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwp-folds .gwp-fold-badge { min-width: 18px; padding: 0 5px; font-size: 8.5px; line-height: 1.55; }
.gwp-folds .gwp-fold-chevron { width: 12px; height: 12px; }
.gwp-folds .gwp-fold-body { padding: 0 10px 10px; }
.gwp-footer { margin-top: 12px; padding-top: 9px; }

/* ---- Requirements pipeline (funnel + compact cards) ---- */
.gwp-req-board { padding: 12px; }
.gwp-req-board .gwp-section-head { margin-bottom: 8px; gap: 8px; }
.gwp-req-board .gwp-icon-tile { width: 28px; height: 28px; border-radius: 9px; }
.gwp-req-board .gwp-section-title { font-size: 13.5px; line-height: 1.3; }
.gwp-req-board .gwp-section-sub { font-size: 9.5px; }
.gwp-funnel {
  display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); align-items: center; gap: 2px;
  margin-top: 2px; padding: 8px 4px 7px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent);
  border-radius: 12px; background: linear-gradient(180deg, color-mix(in srgb, var(--dsw-alias-bg-base) 78%, transparent), color-mix(in srgb, var(--dsw-alias-bg-layer-2) 22%, transparent));
}
.gwp-funnel-node { position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; min-width: 0; }
.gwp-funnel-node:not(:last-child)::after { content: ''; position: absolute; top: 12px; right: -3px; width: 5px; height: 5px; border-top: 1.5px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 55%, transparent); border-right: 1.5px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 55%, transparent); transform: rotate(45deg); }
.gwp-funnel-count { position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 6px; border-radius: 9px; border: 1.5px solid color-mix(in srgb, currentColor 36%, transparent); background: color-mix(in srgb, currentColor 10%, var(--dsw-alias-bg-base)); color: inherit; font-size: 13.5px; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
.gwp-funnel-node.is-backlog { color: var(--dsw-alias-label-secondary); }
.gwp-funnel-node.is-planned { color: var(--gwp-sky); }
.gwp-funnel-node.is-in_progress { color: var(--gwp-violet); }
.gwp-funnel-node.is-review { color: var(--gwp-gold); }
.gwp-funnel-node.is-done { color: var(--gwp-mint); }
.gwp-funnel-node.is-zero .gwp-funnel-count { opacity: .48; border-style: dashed; background: transparent; }
.gwp-funnel-node.is-hot .gwp-funnel-count { box-shadow: 0 0 0 3px color-mix(in srgb, var(--gwp-gold) 18%, transparent); background: color-mix(in srgb, var(--gwp-gold) 18%, var(--dsw-alias-bg-base)); }
.gwp-funnel-node.is-done .gwp-funnel-count { color: var(--dsw-alias-label-primary); }
.gwp-funnel-label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.35; font-weight: 620; }
.gwp-funnel-node.is-hot .gwp-funnel-label { color: color-mix(in srgb, var(--gwp-gold) 80%, var(--dsw-alias-label-primary)); font-weight: 700; }
.gwp-funnel-node.is-in_progress .gwp-funnel-label { color: color-mix(in srgb, var(--gwp-violet) 82%, var(--dsw-alias-label-primary)); }
.gwp-req-list { gap: 5px; margin-top: 8px; }
.gwp-req-item { position: relative; border-radius: 10px; overflow: hidden; background: color-mix(in srgb, var(--dsw-alias-bg-base) 84%, var(--dsw-alias-bg-layer-2)); box-shadow: none; }
.gwp-req-item.is-review.is-open { border-color: color-mix(in srgb, var(--gwp-gold) 40%, var(--dsw-alias-border-l1)); background: linear-gradient(140deg, color-mix(in srgb, var(--gwp-gold) 7%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base) 62%); }
.gwp-req-summary {
  display: grid; grid-template-columns: 4px auto minmax(0, 1fr) auto; align-items: center; column-gap: 6px; row-gap: 4px;
  padding: 7px 8px 7px 0; min-width: 0;
}
div.gwp-req-summary { cursor: default; }
.gwp-req-summary .gwp-priority {
  grid-column: 1; grid-row: 1 / span 2; align-self: stretch; justify-self: start;
  display: block; width: 4px; min-width: 4px; height: auto; padding: 0; border: 0; border-radius: 99px;
  font-size: 0; line-height: 0; color: transparent; overflow: hidden; background: var(--dsw-alias-label-secondary);
}
.gwp-req-summary .gwp-priority.is-P0 { background: var(--gwp-rose); }
.gwp-req-summary .gwp-priority.is-P1 { background: var(--gwp-gold); }
.gwp-req-summary .gwp-priority.is-P2 { background: var(--gwp-sky); }
.gwp-req-summary .gwp-req-id { grid-column: 2; grid-row: 1; align-self: center; font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 8.5px; line-height: 1.5; opacity: .78; white-space: nowrap; }
.gwp-req-summary .gwp-req-title { grid-column: 3; grid-row: 1; min-width: 0; font-size: 12px; line-height: 1.42; font-weight: 620; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: normal; overflow: hidden; text-overflow: ellipsis; overflow-wrap: anywhere; }
.gwp-req-summary .gwp-req-status { grid-column: 4; grid-row: 1; justify-self: end; display: inline-flex; align-items: center; gap: 2px; padding: 1px 5px; font-size: 8.5px; line-height: 1.55; white-space: nowrap; }
.gwp-req-summary .gwp-req-subline { grid-column: 2 / -1; grid-row: 2; display: flex; align-items: center; flex-wrap: wrap; gap: 2px 7px; margin: 0; min-width: 0; }
.gwp-req-flag { display: inline-flex; align-items: center; gap: 2px; font-size: 8.5px; line-height: 1.45; white-space: nowrap; }
.gwp-req-flagtext { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9px; line-height: 1.45; }
.gwp-req-detail { margin: 0 9px 10px; padding-top: 8px; }
.gwp-req-desc { font-size: 11.5px; line-height: 1.62; }
.gwp-req-meta { gap: 3px 7px; margin-top: 7px; font-size: 9px; }
.gwp-req-list .gwp-review.is-panel { padding: 8px; margin-top: 7px; border-radius: 10px; }
.gwp-req-list .gwp-rev-head { font-size: 11px; margin-bottom: 3px; }
.gwp-req-list .gwp-rev-hint { font-size: 9.5px; line-height: 1.5; margin-top: 2px; }
.gwp-req-list .gwp-rev-row { gap: 5px; margin-top: 6px; }
.gwp-req-list .gwp-rev-row .gwp-actionbtn { min-height: 32px; padding: 5px 9px; font-size: 11px; }
.gwp-req-grouphead { display: flex; align-items: center; gap: 5px; margin: 7px 1px 2px; color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.5; font-weight: 720; letter-spacing: .05em; }
.gwp-req-grouphead::after { content: ''; flex: 1; height: 1px; background: color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent); }
.gwp-req-groupcount { padding: 0 5px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 60%, transparent); font-size: 8.5px; font-variant-numeric: tabular-nums; }
.gwp-done-drawer { margin-top: 8px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 88%, transparent); border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent); }
.gwp-done-drawer > summary { display: flex; align-items: center; gap: 6px; padding: 7px 9px; cursor: pointer; list-style: none; color: var(--dsw-alias-label-primary); font-size: 10.5px; line-height: 1.5; font-weight: 650; }
.gwp-done-drawer > summary::-webkit-details-marker { display: none; }
.gwp-done-drawer > summary:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 30%, transparent); border-radius: 10px; }
.gwp-done-drawer > summary .gw-icon { color: var(--gwp-mint); }
.gwp-done-count { margin-left: auto; padding: 0 6px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--gwp-mint) 30%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 10%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-mint) 70%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 700; line-height: 1.6; font-variant-numeric: tabular-nums; }
.gwp-done-chevron { color: var(--dsw-alias-label-secondary); transition: transform .16s ease; }
.gwp-done-drawer[open] .gwp-done-chevron { transform: rotate(180deg); }
.gwp-done-body { padding: 6px 7px 7px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 78%, transparent); }
.gwp-done-body .gwp-req-list { margin-top: 0; gap: 3px; }
.gwp-done-body .gwp-req-item { background: transparent; border-color: transparent; }
.gwp-done-body .gwp-req-item[open] { border-color: var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 80%, transparent); }
.gwp-done-body .gwp-req-summary { padding-top: 5px; padding-bottom: 5px; }
.gwp-done-body .gwp-req-summary .gwp-req-title { -webkit-line-clamp: 1; font-weight: 550; color: var(--dsw-alias-label-secondary); }
.gwp-done-body .gwp-req-status { opacity: .72; }

/* ---- Work orders: current card + history film strip ---- */
.gwp-wo-block { margin-top: 10px; padding-top: 8px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent); }
.gwp-wo-head { margin: 0 0 7px; gap: 6px; }
.gwp-wo-head .gwp-fold-icon { width: 23px; height: 23px; border-radius: 7px; }
.gwp-wo-heading { font-size: 11px; line-height: 1.4; font-weight: 700; }
.gwp-wo-head .gwp-count { font-size: 9px; }
.gwp-wo-currentcard { position: relative; display: flex; flex-direction: column; gap: 5px; min-width: 0; padding: 9px 10px 9px 13px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1)); border-radius: 12px; background: linear-gradient(140deg, color-mix(in srgb, var(--gwp-violet) 8%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base) 68%); overflow: hidden; }
.gwp-wo-currentcard::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: linear-gradient(180deg, var(--gwp-violet), var(--gwp-cyan)); }
.gwp-wo-ctop { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.gwp-wo-cid { padding: 1px 5px; border-radius: 5px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 8.5px; line-height: 1.55; }
.gwp-wo-cbadge { display: inline-flex; align-items: center; gap: 2px; padding: 1px 6px; border-radius: 99px; background: color-mix(in srgb, var(--gwp-violet) 13%, transparent); color: color-mix(in srgb, var(--gwp-violet) 82%, var(--dsw-alias-label-primary)); font-size: 8.5px; line-height: 1.55; font-weight: 720; }
.gwp-wo-cstage { padding: 1px 5px; border-radius: 5px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.55; font-weight: 650; }
.gwp-wo-ctitle { font-size: 11.5px; line-height: 1.5; font-weight: 650; color: var(--dsw-alias-label-primary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.gwp-wo-cmeta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; font-size: 9px; color: var(--dsw-alias-label-secondary); }
.gwp-wo-cmeta .gwp-wo-status { font-size: 8.5px; }
.gwp-wo-history { margin-top: 7px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 86%, transparent); border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 68%, transparent); }
.gwp-wo-history > summary { display: flex; align-items: center; gap: 6px; padding: 6px 9px; cursor: pointer; list-style: none; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.5; font-weight: 620; }
.gwp-wo-history > summary::-webkit-details-marker { display: none; }
.gwp-wo-history > summary:hover { color: var(--dsw-alias-label-primary); }
.gwp-wo-history > summary .gw-icon { color: var(--dsw-alias-label-secondary); }
.gwp-wo-chev { margin-left: auto; transition: transform .16s ease; }
.gwp-wo-history[open] .gwp-wo-chev { transform: rotate(180deg); }
.gwp-wo-film { display: grid; gap: 2px; margin: 0; padding: 2px 5px 6px; max-height: 160px; overflow-y: auto; scrollbar-width: thin; }
.gwp-wo-film .gwp-wo-row { min-height: 28px; padding: 5px 6px 5px 20px; border: 0; border-radius: 7px; background: transparent; font-size: 10px; }
.gwp-wo-film .gwp-wo-row:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 36%, transparent); }
.gwp-wo-film .gwp-wo-row::before { left: 8px; top: 50%; width: 5px; height: 5px; margin-top: -2.5px; }
.gwp-wo-film .gwp-wo-id { font-size: 8.5px; }
.gwp-wo-film .gwp-wo-title { font-size: 10px; font-weight: 560; }
.gwp-wo-film .gwp-wo-stage { font-size: 8px; padding: 0 4px; border-radius: 4px; }
.gwp-wo-film .gwp-wo-status { font-size: 8px; padding: 1px 5px; }
.gwp-wo-empty { margin-top: 0; padding: 8px 9px; font-size: 10.5px; }

/* ---- Art workshop: compact entry, provider pills, image-first cards ---- */
.gwp-art { padding: 12px; border-radius: 16px; }
.gwp-art > .gwp-section-head { margin-bottom: 2px; gap: 8px; }
.gwp-art > .gwp-section-head .gwp-icon-tile { width: 28px; height: 28px; border-radius: 9px; }
.gwp-art > .gwp-section-head .gwp-section-title { font-size: 13.5px; line-height: 1.3; }
.gwp-art > .gwp-section-head .gwp-section-sub { font-size: 9.5px; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.gwp-art-entry { margin: 0; }
.gwp-art-entry > summary, .gwp-art-provider-summary { display: flex; align-items: center; gap: 7px; min-width: 0; cursor: pointer; list-style: none; padding: 2px 0; }
.gwp-art-entry > summary::-webkit-details-marker, .gwp-art-provider-summary::-webkit-details-marker { display: none; }
.gwp-art-entry-ico { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 10px; color: #fff; background: linear-gradient(135deg, #bd4c7d, #f37e98); box-shadow: 0 6px 13px -9px rgba(190, 76, 125, .8); }
.gwp-art-entry-title { font-size: 13.5px; line-height: 1.3; font-weight: 760; letter-spacing: -.012em; color: var(--dsw-alias-label-primary); white-space: nowrap; }
.gwp-art-entry-count { flex: none; padding: 1px 7px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 86%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.6; font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }
.gwp-art-entry-pills { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; min-width: 0; flex: 1; }
.gwp-art-entry-chev, .gwp-art-pf-chev { flex: none; color: var(--dsw-alias-label-secondary); transition: transform .16s ease; }
.gwp-art-entry[open] > summary .gwp-art-entry-chev, .gwp-art-providers-fold[open] > summary .gwp-art-pf-chev { transform: rotate(180deg); }
.gwp-art-provider-pill { display: inline-flex; align-items: center; gap: 3px; padding: 1px 7px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 86%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 66%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.6; font-weight: 600; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.gwp-art-provider-pill::before { content: ''; flex: none; width: 5px; height: 5px; border-radius: 50%; background: var(--dsw-alias-label-secondary); }
.gwp-art-provider-pill.is-tone-ready::before { background: var(--gwp-mint); box-shadow: 0 0 0 2px color-mix(in srgb, var(--gwp-mint) 20%, transparent); }
.gwp-art-provider-pill.is-tone-ready { color: color-mix(in srgb, var(--gwp-mint) 72%, var(--dsw-alias-label-primary)); }
.gwp-art-provider-pill.is-tone-warn::before { background: var(--gwp-gold); }
.gwp-art-provider-pill.is-tone-error::before { background: var(--gwp-rose); }
.gwp-art-provider-pill.is-tone-info::before { background: var(--gwp-sky); }
.gwp-art-provider-pill.is-tone-muted::before { background: color-mix(in srgb, var(--dsw-alias-label-secondary) 65%, transparent); }
.gwp-art-entry-body { margin-top: 9px; padding-top: 8px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent); }
.gwp-art-entry-body .gwp-art-empty { margin: 0 0 8px; padding: 7px 9px; font-size: 10.5px; line-height: 1.55; }
.gwp-art-entry-body .gwp-art-providers { margin-top: 0; padding-top: 0; border-top: 0; }
.gwp-art-providers-fold { margin-top: 9px; padding-top: 8px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent); }
.gwp-art-provider-summary { gap: 6px; padding: 1px 0; }
.gwp-art-provider-summary > .gw-icon { color: var(--dsw-alias-label-secondary); flex: none; }
.gwp-art-provider-summarytext { flex: none; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.5; font-weight: 620; white-space: nowrap; }
.gwp-art-provider-summary .gwp-art-entry-pills { flex: 1; }
.gwp-art-providers-fold[open] > .gwp-art-providers { margin-top: 7px; padding-top: 0; border-top: 0; }
.gwp-art-emptyrow { display: flex; align-items: center; gap: 6px; margin-top: 8px; padding: 7px 9px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 88%, transparent); border-radius: 10px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; }
.gwp-art-emptyrow .gw-icon { flex: none; color: color-mix(in srgb, var(--gwp-rose) 74%, var(--dsw-alias-label-secondary)); }
.gwp-art-open { margin-top: 8px; }
.gwp-art-assets { margin-top: 8px; gap: 6px; }
.gwp-art-asset { padding: 9px; border-radius: 12px; }
.gwp-art-asset-main { grid-template-columns: 64px minmax(0, 1fr); gap: 9px; }
.gwp-art-media.is-thumb { width: 64px; height: 64px; }
.gwp-art-asset .gwp-art-title { font-size: 12px; line-height: 1.4; }
.gwp-art-asset .gwp-art-purpose { font-size: 11.5px; line-height: 1.5; -webkit-line-clamp: 2; }
.gwp-art-shots { grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 6px; margin-top: 7px; }
.gwp-art-media.is-shot { border-radius: 9px; }
.gwp-art-optmain > .gwp-art-media.is-shot { max-width: 190px; }
.gwp-art-asset.is-review .gwp-art-shots { grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); }
.gwp-art-asset.is-review .gwp-art-media.is-thumb { width: 72px; height: 72px; }
.gwp-art-asset.is-review .gwp-art-asset-main { grid-template-columns: 72px minmax(0, 1fr); }
.gwp-art-providers { margin-top: 9px; padding-top: 8px; }
.gwp-art-provider-note { font-size: 9.5px; line-height: 1.55; }
.gwp-art-decision { padding: 9px; border-radius: 11px; }
.gwp-art-question { font-size: 11.5px; line-height: 1.58; }
.gwp-art-options { gap: 5px; margin-top: 7px; }
.gwp-art-option { padding: 7px 8px; gap: 6px; border-radius: 10px; }
.gwp-art-opt-label { font-size: 11.5px; }
.gwp-art-opt-sum, .gwp-art-opt-trade { font-size: 11px; line-height: 1.55; }
.gwp-art-decide { margin-top: 7px; }
.gwp-art-fold > summary { padding: 7px 9px; font-size: 10.5px; }
.gwp-art-foldbody { padding: 2px 7px 7px; }

/* ---- Responsive ---- */
@media (max-width: 360px) {
  .gwp-root { padding: 12px 10px 24px; }
  .gwp-now { padding: 11px 10px 9px; border-radius: 16px; }
  .gwp-hero-main { gap: 9px; }
  .gwp-hero-ring { width: 82px; height: 82px; }
  .gwp-ring-center b { font-size: 19px; }
  .gwp-ring-center span { font-size: 7.5px; }
  .gwp-now-title { font-size: 17px; }
  .gwp-now-summary { font-size: 10.5px; }
  .gwp-track-label { font-size: 8.5px; }
  .gwp-track-dot { width: 22px; height: 22px; }
  .gwp-track-item::before { top: 10px; left: calc(-50% + 13px); right: calc(50% + 13px); }
  .gwp-track-item.is-current .gwp-track-dot { box-shadow: 0 0 0 3px color-mix(in srgb, var(--gwp-violet) 20%, transparent); }
  .gwp-funnel { padding: 7px 2px 6px; }
  .gwp-funnel-count { min-width: 25px; height: 25px; font-size: 12px; border-radius: 8px; }
  .gwp-funnel-node:not(:last-child)::after { top: 11px; right: -3px; }
  .gwp-funnel-label { font-size: 8.5px; }
  .gwp-req-summary { column-gap: 5px; padding-right: 7px; }
  .gwp-req-summary .gwp-req-title { font-size: 11.5px; }
  .gwp-card { padding: 11px; border-radius: 15px; }
  .gwp-art-entry > summary { gap: 5px; }
  .gwp-art-entry-title { font-size: 12.5px; }
  .gwp-art-entry-pills { gap: 3px; }
  .gwp-art-provider-pill { font-size: 8.5px; padding: 1px 5px; }
  .gwp-art-assets .gwp-art-asset-main { grid-template-columns: 56px minmax(0, 1fr); }
  .gwp-art-media.is-thumb { width: 56px; height: 56px; }
}
.gwp-act-fold { margin: 4px 0 8px; }
.gwp-act-fold.is-note { margin: 7px 0 0; }
.gwp-act-fold > summary {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 0;
  color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 620;
  line-height: 1.6; cursor: pointer; list-style: none;
}
.gwp-act-fold > summary::-webkit-details-marker { display: none; }
.gwp-act-fold > summary::before { content: '?'; display: inline-flex; align-items: center; justify-content: center; width: 13px; height: 13px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 42%, transparent); font-size: 8px; font-weight: 800; line-height: 1; }
.gwp-act-fold[open] > summary { color: var(--dsw-alias-label-primary); }
.gwp-act-fold .gwp-card-text { margin-top: 4px; }
.gwp-act-fold .gwp-action-note { margin-top: 4px; }
@media (max-width: 330px) {
  .gwp-hero-ring { width: 74px; height: 74px; }
  .gwp-now-title { font-size: 16px; }
  .gwp-art-entry-pills { flex-wrap: nowrap; overflow: hidden; }
  .gwp-art-provider-pill { flex: 0 1 auto; }
  .gwp-wo-film .gwp-wo-stage { display: none; }
  .gwp-req-summary .gwp-req-status { font-size: 8px; padding: 1px 4px; }
  .gwp-req-summary .gwp-req-id { font-size: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .gwp-track-item.is-current .gwp-track-dot { animation: none; }
  .gwp-ring-fill { transition: none; }
  .gwp-hero-more[open] > summary .gwp-chevron, .gwp-route[open] > summary .gwp-chevron { transition: none; }
  .gwp-done-chevron, .gwp-wo-chev, .gwp-art-entry-chev, .gwp-art-pf-chev { transition: none; }
}
`
