/**
 * Component-local stylesheet for the Game Workflow panel.
 *
 * Only --dsw-alias-* theme tokens are used for color. Derived tints are built
 * with color-mix() over those tokens, so light/dark switching needs no plugin
 * specific overrides. The stylesheet is rendered inside the panel and is
 * removed when the slot unmounts.
 */

export const CSS = `
.gw-root,
.gw-root *,
.gw-root *::before,
.gw-root *::after { box-sizing: border-box; }

.gw-root {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.55;
  text-align: left;
}

.gw-root button,
.gw-root input,
.gw-root textarea { font: inherit; }
.gw-root input,
.gw-root textarea { color: inherit; }
.gw-root button { cursor: pointer; }
.gw-root button:disabled { cursor: not-allowed; }
.gw-root :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }

.gw-icon { display: inline-block; flex: none; vertical-align: middle; }
.gw-scroll { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--dsw-alias-border-l2) transparent; }
.gw-wrap { width: 100%; max-width: 1320px; margin: 0 auto; padding: 26px 28px 40px; }

.gw-topbar {
  flex: none;
  min-height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 0 24px;
  background: var(--dsw-alias-bg-layer-1);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.gw-topbar-left,
.gw-topbar-right { display: flex; align-items: center; gap: 10px; min-width: 0; }
.gw-topbar-right { flex: none; }
.gw-top-note { flex: none; padding: 4px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }

.gw-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
.gw-brand-mark {
  width: 34px; height: 34px; flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 11px;
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, var(--dsw-alias-bg-base));
}
.gw-brand-text { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
.gw-brand-text strong { font-size: 14px; font-weight: 650; letter-spacing: .01em; white-space: nowrap; }
.gw-brand-text small { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.gw-brand-compact .gw-brand-mark { width: 30px; height: 30px; border-radius: 9px; }

.gw-topbar-divider { width: 1px; height: 20px; flex: none; background: var(--dsw-alias-border-l1); }
.gw-topbar-dot { color: var(--dsw-alias-label-secondary); flex: none; }
.gw-topbar-project { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; font-weight: 600; }
.gw-back-btn {
  display: inline-flex; align-items: center; gap: 5px; flex: none;
  padding: 6px 8px; border: 0; border-radius: 8px;
  color: var(--dsw-alias-label-secondary); background: transparent; font-size: 12.5px;
}
.gw-back-btn:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.gw-back-btn:disabled { opacity: .45; }

.gw-team-chip {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 5px 10px; border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-brand-primary); font-size: 12px; font-weight: 600; white-space: nowrap;
}
.gw-team-chip:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, var(--dsw-alias-bg-layer-1)); }

/* Shared primitives */
.gw-spinner {
  display: inline-block; flex: none;
  border: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent);
  border-top-color: var(--dsw-alias-brand-primary);
  border-radius: 50%;
  animation: gw-spin .8s linear infinite;
}
@keyframes gw-spin { to { transform: rotate(360deg); } }

/* Conversation-first director experience */
.gw-director-card {
  position: relative;
  isolation: isolate;
  padding: 26px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, var(--dsw-alias-border-l1));
  border-radius: 22px;
  background:
    radial-gradient(120% 150% at 100% 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent), transparent 55%),
    var(--dsw-alias-bg-layer-1);
  box-shadow: 0 10px 34px color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  overflow: hidden;
}
.gw-director-top { display: flex; align-items: flex-start; gap: 15px; }
.gw-director-avatar {
  flex: none; width: 48px; height: 48px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 16px; color: var(--dsw-alias-label-primary-inverted); background: var(--dsw-alias-brand-primary);
  box-shadow: 0 7px 18px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent);
}
.gw-director-intro { min-width: 0; }
.gw-director-intro .gw-eyebrow { margin-bottom: 5px; }
.gw-director-title { margin: 0; font-size: clamp(22px, 2.4vw, 29px); line-height: 1.3; letter-spacing: -.025em; font-weight: 720; }
.gw-director-detail { margin: 9px 0 0; max-width: 72ch; color: var(--dsw-alias-label-secondary); font-size: 13.5px; line-height: 1.8; }
.gw-director-visual {
  display: flex; align-items: flex-start; gap: 9px; margin-top: 17px; padding: 11px 13px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l1)); border-radius: 13px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary);
}
.gw-director-visual > .gw-icon { flex: none; margin-top: 2px; color: var(--dsw-alias-brand-primary); }
.gw-director-visual p { margin: 0; font-size: 12.5px; line-height: 1.7; }
.gw-director-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-top: 19px; }
.gw-director-hint { margin: 11px 2px 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; }
.gw-director-roster { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 10px; margin-top: 18px; padding-top: 15px; border-top: 1px dashed var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); font-size: 12px; }
.gw-director-roster > span:first-child { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
.gw-director-roster-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.gw-director-role { padding: 3px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 99px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 11.5px; }
.gw-director-more { font-size: 11.5px; }
.gw-director-draft { padding: 17px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 18px; background: var(--dsw-alias-bg-layer-1); }
.gw-director-draft-wrap .gw-director-draft { margin-top: 19px; padding: 17px 0 0; border: 0; border-top: 1px dashed var(--dsw-alias-border-l2); border-radius: 0; background: transparent; }
.gw-director-draft-head { display: flex; align-items: center; gap: 7px; margin-bottom: 10px; }
.gw-director-draft-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 9px; margin: 0; }
.gw-director-draft-row { min-width: 0; padding: 11px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-base); }
.gw-director-draft-row dt { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; letter-spacing: .02em; }
.gw-director-draft-row dd { margin: 5px 0 0; color: var(--dsw-alias-label-primary); font-size: 12.6px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.gw-director-start { margin-top: 15px; border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 12px; }
.gw-director-start > summary { display: flex; align-items: center; gap: 6px; cursor: pointer; color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 560; list-style: none; }
.gw-director-start > summary::-webkit-details-marker { display: none; }
.gw-director-start > p { margin: 10px 0 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.7; }
.gw-director-starter { margin: 0; padding: 11px 13px; border: 0; border-left: 3px solid var(--dsw-alias-brand-primary); border-radius: 0 11px 11px 0; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.75; white-space: pre-wrap; }
.gw-director-start > .gw-btn { margin-top: 10px; }

.gw-stage-advanced, .gw-checks-advanced { background: transparent; }
.gw-stage-advanced > summary, .gw-checks-advanced > summary { padding: 12px 15px; color: var(--dsw-alias-label-secondary); }
.gw-advanced { border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; }
.gw-advanced > summary {
  display: flex; align-items: center; gap: 6px; cursor: pointer; list-style: none;
  font-size: 12.5px; font-weight: 560;
}
.gw-advanced > summary::-webkit-details-marker { display: none; }
.gw-advanced[open] > summary { border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-primary); }
.gw-advanced-hint { margin: 0; padding: 11px 15px 2px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.7; }
.gw-stage-advanced > .gw-guide { border: 0; border-radius: 0; background: transparent; box-shadow: none; }
.gw-stage-advanced > .gw-card, .gw-stage-advanced > .gw-wizard-card, .gw-stage-advanced > .gw-director-card { margin: 13px; }
.gw-stage-advanced > .gw-autocomplete-card, .gw-stage-advanced > .gw-locked-card { margin: 13px; }
.gw-stage-advanced > .gw-prompt-card { margin: 13px; }
.gw-stage-advanced > .gw-stage-form, .gw-stage-advanced > .gw-form-card { margin: 13px; }
.gw-checks-advanced { margin-top: 11px; padding-top: 9px; border-top: 1px solid var(--dsw-alias-border-l1); }
.gw-checks-advanced > summary { padding: 4px 0; font-size: 11.5px; font-weight: 560; }
.gw-checks-advanced > .gw-fineprint { margin: 5px 0 9px; }
.gw-checks-advanced .gw-check-list { margin-top: 0; }
@media (prefers-reduced-motion: reduce) {
  .gw-spinner { animation-duration: 1.8s; }
  .gw-root * { scroll-behavior: auto !important; }
}

.gw-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  max-width: 100%; min-height: 34px;
  padding: 8px 14px;
  border: 1px solid transparent; border-radius: 10px;
  font-size: 13px; font-weight: 620; line-height: 1.25;
  white-space: nowrap;
  transition: background-color .15s ease, border-color .15s ease, color .15s ease, transform .15s ease;
}
.gw-btn > span { overflow: hidden; text-overflow: ellipsis; }
.gw-btn:active:not(:disabled) { transform: translateY(1px); }
.gw-btn:disabled { opacity: .46; }
.gw-btn-sm { min-height: 30px; padding: 6px 10px; border-radius: 8px; font-size: 12px; }
.gw-btn-lg { min-height: 42px; padding: 10px 18px; border-radius: 12px; font-size: 14px; }
.gw-btn-primary {
  color: var(--dsw-alias-label-primary-inverted);
  background: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary);
}
.gw-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary)); }
.gw-btn-secondary {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-1);
  border-color: var(--dsw-alias-border-l2);
}
.gw-btn-secondary:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1));
}
.gw-btn-ghost { color: var(--dsw-alias-label-secondary); background: transparent; border-color: transparent; }
.gw-btn-ghost:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.gw-btn-danger {
  color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, var(--dsw-alias-bg-layer-1));
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, var(--dsw-alias-border-l1));
}
.gw-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 18%, var(--dsw-alias-bg-layer-1)); }

.gw-icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; flex: none; padding: 0;
  border: 0; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-secondary);
}
.gw-icon-btn:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.gw-icon-btn:disabled { opacity: .4; }

.gw-badge {
  display: inline-flex; align-items: center; gap: 4px;
  max-width: 100%; padding: 2px 8px;
  border: 1px solid transparent; border-radius: 999px;
  font-size: 11px; font-weight: 620; line-height: 1.45; white-space: nowrap;
}
.gw-badge-neutral { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l1); }
.gw-badge-success { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }
.gw-badge-warn { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); }
.gw-badge-danger { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }

.gw-progress { height: 8px; width: 100%; overflow: hidden; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); }
.gw-progress.is-small { height: 5px; }
.gw-progress-fill { display: block; height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); transition: width .3s ease; }

.gw-card {
  padding: 20px 22px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 18px;
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent);
}
.gw-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.gw-card-head-main { display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
.gw-card-head h2 { margin: 0; font-size: 15.5px; line-height: 1.35; font-weight: 660; letter-spacing: -.005em; }
.gw-card-head p { margin: 4px 0 0; max-width: 72ch; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.65; }
.gw-icon-tile {
  width: 36px; height: 36px; flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 11px;
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-base));
}
.gw-icon-tile-accent { color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary); }
.gw-card-lead { margin: 12px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.65; }
.gw-card-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.gw-fineprint { margin: 10px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.65; }
.gw-center-note { text-align: center; }

.gw-callout {
  display: flex; align-items: flex-start; gap: 8px;
  margin-top: 12px; padding: 9px 11px;
  border: 1px solid transparent; border-radius: 10px;
  font-size: 12.5px; line-height: 1.6;
}
.gw-callout p { margin: 0; }
.gw-callout strong { display: block; font-weight: 650; }
.gw-callout-info { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l1); }
.gw-callout-success { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, transparent); }
.gw-callout-warn { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, transparent); }
.gw-callout-softwarn { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, var(--dsw-alias-bg-base)); border-color: var(--dsw-alias-border-l1); }
.gw-callout-error { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 24%, transparent); }
.gw-inline-error {
  display: flex; align-items: flex-start; gap: 7px;
  margin-top: 10px; padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 24%, transparent);
  border-radius: 9px;
  color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
  font-size: 12.5px; line-height: 1.55;
}
.gw-empty-inline {
  display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px;
  margin-top: 14px; padding: 18px 14px;
  border: 1px dashed var(--dsw-alias-border-l2); border-radius: 12px;
  color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.65;
}
.gw-empty-inline p { margin: 0; }

/* Landing */
.gw-home { max-width: 1280px; padding-top: 32px; }
.gw-hero { display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(340px, .88fr); gap: 32px; align-items: stretch; }
.gw-hero-copy { padding: 12px 0 8px; }
.gw-eyebrow {
  display: flex; align-items: center; gap: 7px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px; font-weight: 620; letter-spacing: .055em; text-transform: uppercase;
}
.gw-eyebrow-dot { width: 7px; height: 7px; border-radius: 99px; background: var(--dsw-alias-brand-primary); flex: none; }
.gw-hero-title {
  display: flex; flex-direction: column; gap: 2px;
  margin: 16px 0 16px;
  font-size: clamp(34px, 4.1vw, 54px); font-weight: 700; line-height: 1.17; letter-spacing: -.03em;
}
.gw-hero-title-accent { color: var(--dsw-alias-brand-primary); }
.gw-hero-desc { max-width: 60ch; margin: 0 0 24px; color: var(--dsw-alias-label-secondary); font-size: 15px; line-height: 1.78; }
.gw-hero-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.gw-route-board {
  display: flex; flex-direction: column; gap: 13px;
  padding: 20px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 22px;
  background:
    linear-gradient(155deg,
      color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-1)),
      var(--dsw-alias-bg-layer-1) 58%,
      color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, var(--dsw-alias-bg-layer-1)));
  box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
}
.gw-route-board-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.gw-route-board-head h2 { margin: 0; font-size: 16.5px; font-weight: 670; }
.gw-route-board-head p { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.55; }
.gw-route-deco { width: 38px; height: 38px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 12px; color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary); }
.gw-route-list { display: flex; flex-direction: column; gap: 6px; }
.gw-route-row {
  display: flex; align-items: flex-start; gap: 10px;
  padding: 7px 9px; border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 56%, transparent);
}
.gw-route-code {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  min-width: 34px; height: 24px; padding: 0 6px;
  border-radius: 7px;
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; font-weight: 700; letter-spacing: .03em;
}
.gw-route-code.is-end { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.gw-route-row-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.gw-route-row-text strong { font-size: 12.5px; font-weight: 640; }
.gw-route-row-text span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }

.gw-home-section { margin-top: 42px; }
.gw-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.gw-section-head h2 { margin: 0; font-size: 18px; font-weight: 660; letter-spacing: -.01em; }
.gw-section-head p { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.gw-section-count { flex: none; padding: 2px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); font-size: 11.5px; }
.gw-empty-panel {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 18px 20px;
  border: 1px dashed var(--dsw-alias-border-l2); border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1);
}
.gw-empty-icon { width: 46px; height: 46px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 13px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.gw-empty-panel > div { min-width: 0; flex: 1; }
.gw-empty-panel h3 { margin: 0 0 2px; font-size: 14px; }
.gw-empty-panel p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.6; }

.gw-project-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.gw-proj-card {
  display: flex; flex-direction: column; gap: 9px; min-width: 0;
  padding: 16px; text-align: left;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  transition: transform .15s ease, border-color .15s ease, box-shadow .15s ease;
}
.gw-proj-card:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1));
  box-shadow: 0 10px 26px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
}
.gw-proj-card:disabled { opacity: .6; }
.gw-proj-card-top { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
.gw-proj-icon { width: 32px; height: 32px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 9px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.gw-proj-name { flex: 1; min-width: 80px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 660; }
.gw-proj-stage { color: var(--dsw-alias-brand-primary); font-size: 11.5px; font-weight: 600; }
.gw-proj-path { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; }
.gw-proj-progress { display: flex; align-items: center; gap: 9px; }
.gw-proj-progress .gw-progress { flex: 1; }
.gw-proj-progress > span { flex: none; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.gw-proj-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.gw-proj-open { display: inline-flex; color: var(--dsw-alias-brand-primary); }

.gw-role-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.gw-role-card { padding: 18px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); }
.gw-role-card-lead { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.gw-role-card-icon { width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.gw-role-card h3 { margin: 12px 0 6px; font-size: 14px; font-weight: 660; }
.gw-role-card p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.7; }

.gw-home-steps { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
.gw-home-steps li { display: flex; gap: 9px; align-items: flex-start; padding: 13px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px; background: var(--dsw-alias-bg-layer-1); }
.gw-home-steps p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; }
.gw-home-step-num { width: 22px; height: 22px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 99px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-size: 11px; font-weight: 700; }
.gw-home-tip { display: flex; align-items: flex-start; gap: 10px; margin-top: 14px; padding: 12px 14px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.gw-home-tip .gw-icon { margin-top: 2px; color: var(--dsw-alias-brand-primary); }
.gw-home-tip strong { display: block; color: var(--dsw-alias-label-primary); font-size: 12.5px; }
.gw-home-tip p { margin: 2px 0 0; font-size: 12px; line-height: 1.65; }
.gw-loading-block { min-height: 360px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: var(--dsw-alias-label-secondary); }
.gw-error-card { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 20px; border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, var(--dsw-alias-border-l1)); }
.gw-error-card h2 { margin: 0 0 4px; font-size: 15px; color: var(--dsw-alias-state-error-primary); }
.gw-error-card p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.6; }
.gw-error-card > div { flex: 1; min-width: 0; }
.gw-home-busy { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center; gap: 10px; color: var(--dsw-alias-label-secondary); font-size: 13px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent); backdrop-filter: blur(2px); }

/* Project workbench */
.gw-project-wrap { padding-top: 20px; }
.gw-project-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: 16px; flex-wrap: wrap; }
.gw-project-head-main { min-width: 0; }
.gw-project-head h1 { margin: 5px 0 4px; font-size: 25px; line-height: 1.25; font-weight: 680; letter-spacing: -.015em; }
.gw-project-path { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: min(68ch, 74vw); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; }
.gw-project-progress { flex: 1 1 260px; max-width: 360px; min-width: 220px; }
.gw-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 7px; font-size: 12px; }
.gw-progress-top strong { font-weight: 650; }
.gw-progress-top span { color: var(--dsw-alias-label-secondary); white-space: nowrap; }

.gw-rail { display: flex; gap: 8px; overflow-x: auto; margin: 4px 0 16px; padding: 2px 2px 7px; scrollbar-width: thin; }
.gw-rail-item {
  flex: 1 0 114px; min-width: 110px;
  display: flex; flex-direction: column; gap: 6px;
  padding: 8px 10px; text-align: left;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
  transition: border-color .15s ease, background-color .15s ease, box-shadow .15s ease;
}
.gw-rail-item:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1)); }
.gw-rail-item.is-passed { color: var(--dsw-alias-label-primary); }
.gw-rail-item.is-current { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-1)); }
.gw-rail-item.is-locked { background: transparent; color: var(--dsw-alias-label-secondary); }
.gw-rail-item.is-selected { box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 62%, transparent); border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); }
.gw-rail-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 16px; }
.gw-rail-code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; font-weight: 700; letter-spacing: .04em; }
.gw-rail-item.is-passed .gw-rail-code { color: var(--dsw-alias-state-success-primary); }
.gw-rail-item.is-current .gw-rail-code { color: var(--dsw-alias-brand-primary); }
.gw-rail-dot { width: 7px; height: 7px; flex: none; border-radius: 99px; background: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.gw-rail-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; }

.gw-done-banner {
  display: flex; align-items: flex-start; gap: 14px;
  margin: 2px 0 16px; padding: 18px 20px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, var(--dsw-alias-border-l1));
  border-radius: 18px;
  background: linear-gradient(135deg,
    color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, var(--dsw-alias-bg-layer-1)),
    var(--dsw-alias-bg-layer-1) 62%,
    color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)));
}
.gw-done-icon { width: 46px; height: 46px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 13px; color: var(--dsw-alias-bg-base); background: var(--dsw-alias-state-success-primary); }
.gw-done-main { min-width: 0; flex: 1; }
.gw-done-main h2 { margin: 5px 0 5px; font-size: 19px; font-weight: 680; letter-spacing: -.01em; }
.gw-done-main > p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.7; max-width: 72ch; }
.gw-done-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(180px, .7fr); gap: 16px; margin-top: 12px; }
.gw-done-grid h3 { margin: 0 0 5px; font-size: 12.5px; font-weight: 650; }
.gw-done-grid ul { margin: 0; padding-left: 18px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.75; }
.gw-done-grid .gw-fineprint { margin: 0; }

.gw-layout { display: grid; grid-template-columns: minmax(0, 1fr) 362px; gap: 20px; align-items: start; }
.gw-main-col { min-width: 0; display: flex; flex-direction: column; gap: 14px; }
.gw-side-col {
  min-width: 0; display: flex; flex-direction: column; gap: 14px;
  position: sticky; top: 14px;
  max-height: calc(100vh - 84px);
  overflow-y: auto; padding: 2px 4px 2px 2px;
  scrollbar-width: thin;
}

.gw-stage-head { display: flex; align-items: flex-start; gap: 13px; padding: 2px 2px 0; }
.gw-stage-code-big {
  width: 50px; height: 50px; flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent);
  border-radius: 15px;
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-1));
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 15px; font-weight: 700; letter-spacing: .03em;
}
.gw-stage-code-big.is-passed { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 26%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, var(--dsw-alias-bg-layer-1)); }
.gw-stage-code-big.is-locked { color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.gw-stage-head-text { min-width: 0; padding-top: 1px; }
.gw-stage-head h2 { margin: 3px 0 2px; font-size: 24px; line-height: 1.3; font-weight: 680; letter-spacing: -.015em; }
.gw-stage-tagline { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.6; }

.gw-guide { padding: 19px 21px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 18px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
.gw-guide h3 { margin: 0 0 8px; font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-secondary); letter-spacing: .035em; }
.gw-guide-summary { margin: 0 0 7px; font-size: 14.5px; font-weight: 560; line-height: 1.65; }
.gw-guide-intro { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.75; max-width: 82ch; }
.gw-artifacts { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.gw-artifacts-label { margin-right: 2px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.gw-artifacts code { padding: 2px 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; }
.gw-guide-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 15px; }
.gw-guide-box { padding: 11px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-base); min-width: 0; }
.gw-guide-box h4 { display: flex; align-items: center; gap: 5px; margin: 0 0 6px; font-size: 11.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.gw-guide-box ul { margin: 0; padding-left: 16px; color: var(--dsw-alias-label-secondary); font-size: 11.8px; line-height: 1.7; }
.gw-guide-box p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11.8px; line-height: 1.7; }
.gw-guide-box.is-forbidden { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 22%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 4%, var(--dsw-alias-bg-base)); }
.gw-guide-box.is-forbidden h4 { color: var(--dsw-alias-state-warn-primary); }
.gw-guide-box.is-tip { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 4%, var(--dsw-alias-bg-base)); }
.gw-guide-box.is-tip h4 { color: var(--dsw-alias-brand-primary); }

.gw-autocomplete-card { display: flex; align-items: flex-start; gap: 10px; padding: 13px 15px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, var(--dsw-alias-border-l1)); border-radius: 13px; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, var(--dsw-alias-bg-layer-1)); }
.gw-autocomplete-card > .gw-icon { margin-top: 1px; color: var(--dsw-alias-state-success-primary); }
.gw-autocomplete-card strong { display: block; font-size: 13px; }
.gw-autocomplete-card p { margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; }
.gw-locked-card { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; padding: 18px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 16px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 60%, transparent); }
.gw-big-lock { width: 42px; height: 42px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 12px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
.gw-locked-card > div, .gw-gate-locked > p { flex: 1; min-width: 180px; }
.gw-locked-card h3 { margin: 0 0 3px; font-size: 14px; }
.gw-locked-card p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.65; }
.gw-passed-note { display: flex; align-items: center; gap: 7px; padding: 9px 12px; border-radius: 10px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); font-size: 12.5px; }

/* Wizard */
.gw-wizard { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1)); background: linear-gradient(160deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 46%); }
.gw-wizard-steps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin-top: 16px; }
.gw-wizard-step { display: flex; align-items: center; gap: 6px; padding: 7px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 560; text-align: left; min-width: 0; }
.gw-wizard-step > span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gw-wizard-step.is-current { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent); font-weight: 650; }
.gw-wizard-step.is-done { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 22%, var(--dsw-alias-border-l1)); }
.gw-wizard-step-num { width: 19px; height: 19px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 99px; background: var(--dsw-alias-bg-layer-2); font-size: 10.5px; font-weight: 700; }
.gw-wizard-step.is-current .gw-wizard-step-num { color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary); }
.gw-wizard-step.is-done .gw-wizard-step-num { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, transparent); }
.gw-wizard-body { margin-top: 17px; }
.gw-wizard-progress { margin-bottom: 10px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; letter-spacing: .02em; }
.gw-wizard-step-title { margin: 0 0 5px; font-size: 15.5px; font-weight: 660; line-height: 1.45; }
.gw-wizard-step-help { margin: 0 0 12px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.7; max-width: 80ch; }
.gw-wizard-subhead { margin-top: 18px; font-size: 14px; }
.gw-wizard-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--dsw-alias-border-l1); }
.gw-choice-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
.gw-choice {
  display: flex; align-items: flex-start; gap: 9px;
  width: 100%; min-width: 0; padding: 12px 13px;
  text-align: left;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  transition: border-color .15s ease, background-color .15s ease, box-shadow .15s ease;
}
.gw-choice:hover:not(:disabled) { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1)); }
.gw-choice.is-selected { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-base)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 34%, transparent); }
.gw-choice.tone-good.is-selected { border-color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, var(--dsw-alias-bg-base)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-success-primary) 34%, transparent); }
.gw-choice.tone-warn.is-selected { border-color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-base)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, transparent); }
.gw-choice.tone-danger.is-selected { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-base)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, transparent); }
.gw-choice:disabled { opacity: .75; }
.gw-choice.is-disabled { opacity: .55; }
.gw-choice-radio { width: 17px; height: 17px; flex: none; margin-top: 2px; display: inline-flex; align-items: center; justify-content: center; border: 1.5px solid var(--dsw-alias-border-l2); border-radius: 99px; background: var(--dsw-alias-bg-base); }
.gw-choice.is-selected .gw-choice-radio { border-color: var(--dsw-alias-brand-primary); }
.gw-choice.tone-good.is-selected .gw-choice-radio { border-color: var(--dsw-alias-state-success-primary); }
.gw-choice.tone-warn.is-selected .gw-choice-radio { border-color: var(--dsw-alias-state-warn-primary); }
.gw-choice.tone-danger.is-selected .gw-choice-radio { border-color: var(--dsw-alias-state-error-primary); }
.gw-choice-dot { width: 8px; height: 8px; border-radius: 99px; background: var(--dsw-alias-brand-primary); }
.gw-choice.tone-good.is-selected .gw-choice-dot { background: var(--dsw-alias-state-success-primary); }
.gw-choice.tone-warn.is-selected .gw-choice-dot { background: var(--dsw-alias-state-warn-primary); }
.gw-choice.tone-danger.is-selected .gw-choice-dot { background: var(--dsw-alias-state-error-primary); }
.gw-choice-body { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.gw-choice-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.gw-choice-head strong { font-size: 12.8px; font-weight: 650; line-height: 1.45; overflow-wrap: anywhere; }
.gw-diff { flex: none; color: var(--dsw-alias-state-warn-primary); font-size: 10.5px; line-height: 1.5; letter-spacing: .05em; white-space: nowrap; }
.gw-choice-tagline { color: var(--dsw-alias-brand-primary); font-size: 11.5px; line-height: 1.5; }
.gw-choice-desc { color: var(--dsw-alias-label-secondary); font-size: 11.6px; line-height: 1.65; }
.gw-choice-example { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.6; padding-top: 4px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.gw-choice-note { color: var(--dsw-alias-state-error-primary); font-size: 11px; }
.gw-choice-grid.is-compact .gw-choice { padding: 10px 11px; }
.gw-choice-grid.is-compact .gw-choice-head strong { font-size: 12.2px; }
.gw-choice-grid.is-compact .gw-choice-desc { font-size: 11.3px; }
.gw-direction-summary { display: flex; flex-direction: column; gap: 12px; padding: 15px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-base); }
.gw-direction-main { display: flex; align-items: flex-start; gap: 10px; color: var(--dsw-alias-brand-primary); }
.gw-direction-main strong { display: block; color: var(--dsw-alias-label-primary); font-size: 16px; font-weight: 660; line-height: 1.45; }
.gw-direction-main span { display: block; margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55; }
.gw-direction-facts { display: flex; flex-wrap: wrap; gap: 6px; }
.gw-check-line { display: flex; align-items: flex-start; gap: 8px; margin-top: 12px; color: var(--dsw-alias-label-secondary); font-size: 12.3px; line-height: 1.6; cursor: pointer; }
.gw-check-line input { margin: 3px 0 0; accent-color: var(--dsw-alias-brand-primary); flex: none; }
.gw-direction-card .gw-card-head { align-items: flex-start; }
.gw-direction-card .gw-card-actions { margin-top: 14px; }

/* Fields */
.gw-form-card.is-readonly { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, var(--dsw-alias-bg-base)); }
.gw-form-fields { display: flex; flex-direction: column; gap: 20px; margin-top: 18px; }
.gw-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.gw-field-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.gw-field-label { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; color: var(--dsw-alias-label-primary); font-size: 13.2px; font-weight: 650; line-height: 1.5; }
.gw-required { font-style: normal; padding: 1px 5px; border-radius: 5px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); font-size: 10px; font-weight: 600; }
.gw-optional { padding: 1px 5px; border-radius: 5px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); font-size: 10px; font-weight: 500; }
.gw-draft-hint { display: inline-flex; align-items: center; gap: 4px; color: var(--dsw-alias-brand-primary); font-size: 11px; line-height: 1.5; }
.gw-field-help { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.2px; line-height: 1.7; }
.gw-input {
  width: 100%; min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font-size: 13.2px; line-height: 1.6;
  transition: border-color .15s ease, box-shadow .15s ease;
}
.gw-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .72; }
.gw-input:hover:not(:disabled):not([readonly]) { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l2)); }
.gw-input:focus { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.gw-input[readonly], .gw-input:disabled { cursor: default; background: var(--dsw-alias-bg-layer-2); opacity: .88; }
.gw-textarea { resize: vertical; min-height: 62px; }
.gw-rows { display: flex; flex-direction: column; gap: 9px; }
.gw-row-item { padding: 9px 10px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 54%, transparent); }
.gw-row-item.is-readonly { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 38%, transparent); }
.gw-row-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; min-height: 22px; }
.gw-row-index { color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; letter-spacing: .02em; }
.gw-row-remove { width: 24px; height: 24px; color: var(--dsw-alias-label-secondary); }
.gw-row-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
.gw-row-grid.is-single { grid-template-columns: 1fr; }
.gw-subfield { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.gw-subfield-label { color: var(--dsw-alias-label-secondary); font-size: 11.2px; font-weight: 600; line-height: 1.5; }
.gw-row-add { display: flex; }
.gw-form-title-line { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.gw-form-head-actions { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; }
.gw-archived-line, .gw-approved-line { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 12px; padding: 8px 10px; border-radius: 9px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); font-size: 11.8px; line-height: 1.5; }
.gw-archived-line code { padding: 1px 5px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px; background: var(--dsw-alias-bg-base); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; }
.gw-approved-line { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, transparent); }
.gw-form-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin-top: 22px; padding-top: 16px; border-top: 1px solid var(--dsw-alias-border-l1); }
.gw-form-foot-main { flex: 1 1 200px; min-width: 0; }
.gw-form-foot-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; }
.gw-form-foot-hint.is-warn { color: var(--dsw-alias-state-warn-primary); }
.gw-form-foot-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-left: auto; }
.gw-archived-card .gw-archived-list { display: flex; flex-direction: column; gap: 7px; margin-top: 14px; }
.gw-archived-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-base); font-size: 12px; }
.gw-archived-row code { color: var(--dsw-alias-brand-primary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; font-weight: 650; }
.gw-archived-row em { margin-left: auto; color: var(--dsw-alias-label-secondary); font-style: normal; font-size: 11px; }

/* Team and roster */
.gw-team-flow { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 14px 0 0; padding: 0; list-style: none; }
.gw-team-flow li { display: flex; align-items: flex-start; gap: 8px; padding: 9px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; background: var(--dsw-alias-bg-base); min-width: 0; }
.gw-team-flow li:first-child { grid-column: 1 / -1; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-base)); }
.gw-flow-num { width: 21px; height: 21px; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 99px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-size: 10.5px; font-weight: 700; }
.gw-team-flow strong { display: block; font-size: 12px; font-weight: 650; line-height: 1.5; }
.gw-team-flow p { margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11.4px; line-height: 1.65; }
.gw-roster-block { margin-top: 14px; padding-top: 13px; border-top: 1px solid var(--dsw-alias-border-l1); }
.gw-roster-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
.gw-roster-head > div { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.gw-roster-head strong { font-size: 13px; font-weight: 650; }
.gw-roster-head span { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.gw-roster-list { display: flex; flex-direction: column; gap: 6px; }
.gw-roster-row { display: flex; align-items: flex-start; gap: 10px; padding: 8px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); }
.gw-role-name { flex: none; max-width: 46%; padding: 2px 6px; border-radius: 6px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; line-height: 1.65; overflow-wrap: anywhere; }
.gw-roster-row-body { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.gw-roster-row-body strong { font-size: 12px; font-weight: 650; line-height: 1.5; }
.gw-roster-row-body p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11.4px; line-height: 1.6; }
.gw-roster-row-body .gw-roster-meta { color: var(--dsw-alias-label-secondary); font-size: 10.8px; }
.gw-empty-roster { margin-top: 0; }
.gw-empty-roster .gw-fineprint { margin: 0; }
.gw-roster-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.gw-role-detail { padding: 13px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-base); min-width: 0; }
.gw-role-detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.gw-role-title { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; min-width: 0; }
.gw-role-title strong { font-size: 13px; font-weight: 650; }
.gw-role-title code { padding: 1px 6px; border-radius: 5px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; }
.gw-role-dl { display: flex; flex-direction: column; gap: 7px; margin: 0; }
.gw-role-dl dt { margin-bottom: 1px; color: var(--dsw-alias-label-secondary); font-size: 10.8px; font-weight: 600; letter-spacing: .02em; }
.gw-role-dl dd { margin: 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.65; overflow-wrap: anywhere; }

/* Gate card */
.gw-gate-card .gw-card-head { margin-bottom: 4px; }
.gw-gate-locked { display: flex; flex-direction: column; align-items: flex-start; gap: 9px; margin-top: 11px; }
.gw-gate-locked p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.3px; line-height: 1.65; }
.gw-blockers { margin-top: 12px; padding: 10px 11px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, var(--dsw-alias-border-l1)); border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 6%, transparent); }
.gw-blockers-title { display: block; color: var(--dsw-alias-state-warn-primary); font-size: 12px; font-weight: 650; }
.gw-blockers ul { display: flex; flex-direction: column; gap: 5px; margin: 6px 0 0; padding: 0; list-style: none; }
.gw-blockers li { display: flex; align-items: flex-start; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 11.8px; line-height: 1.6; }
.gw-blockers li .gw-icon { flex: none; margin-top: 3px; color: var(--dsw-alias-state-warn-primary); }
.gw-checks-block { margin-top: 12px; }
.gw-side-subtitle { margin: 0 0 7px; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 650; }
.gw-check-list { display: flex; flex-direction: column; gap: 6px; }
.gw-check-item {
  display: flex; align-items: flex-start; gap: 8px; width: 100%;
  padding: 8px 9px; text-align: left;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font-size: 12px; line-height: 1.55;
  transition: border-color .15s ease, background-color .15s ease;
}
.gw-check-item:hover:not(:disabled):not(.is-static) { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 36%, var(--dsw-alias-border-l1)); }
.gw-check-item.is-checked { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, var(--dsw-alias-bg-base)); }
.gw-check-item:disabled { cursor: default; }
.gw-check-item.is-static { opacity: 1; }
.gw-check-box { width: 17px; height: 17px; flex: none; margin-top: 1px; display: inline-flex; align-items: center; justify-content: center; border: 1.5px solid var(--dsw-alias-border-l2); border-radius: 5px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-bg-base); }
.gw-check-item.is-checked .gw-check-box { border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-primary); }
.gw-check-text { min-width: 0; }
.gw-gate-actions { display: flex; flex-direction: column; gap: 7px; margin-top: 14px; }
.gw-gate-actions > .gw-btn { width: 100%; min-height: 38px; }
.gw-gate-actions > .gw-fineprint { margin-top: 0; }
.gw-gate-secondary { display: flex; justify-content: center; margin-top: 2px; }

/* Reports and prompts */
.gw-report-card .gw-card-head { margin-bottom: 6px; }
.gw-plan { margin-top: 10px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-base); }
.gw-plan summary { cursor: pointer; color: var(--dsw-alias-label-secondary); font-size: 11.8px; font-weight: 600; }
.gw-plan-text, .gw-prompt-text {
  margin: 8px 0 0; padding: 9px 10px;
  max-height: 165px; overflow: auto;
  border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere;
  scrollbar-width: thin;
}
.gw-report-sections { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
.gw-report-section h3 { margin: 0 0 3px; color: var(--dsw-alias-label-secondary); font-size: 11.2px; font-weight: 650; letter-spacing: .02em; }
.gw-prose { color: var(--dsw-alias-label-primary); font-size: 12.2px; line-height: 1.68; white-space: pre-wrap; overflow-wrap: anywhere; }
.gw-prompt-text { margin-top: 9px; max-height: 190px; }
.gw-prompt-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 11px; }
.gw-prompt-actions > .gw-btn { flex: 1 1 120px; }
.gw-prompt-locked { display: flex; align-items: flex-start; gap: 9px; margin-top: 11px; padding: 10px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 45%, transparent); font-size: 12.2px; line-height: 1.6; }
.gw-prompt-locked > .gw-icon { margin-top: 1px; flex: none; }
.gw-prompt-locked p { margin: 0; }
.gw-prompt-reason { margin-top: 4px !important; color: var(--dsw-alias-state-warn-primary); font-size: 11.5px; }
.gw-copied-line { display: flex; align-items: center; gap: 6px; margin-top: 9px; color: var(--dsw-alias-state-success-primary); font-size: 12px; font-weight: 600; }

/* Modals and toast */
.gw-modal-backdrop {
  position: fixed; inset: 0; z-index: 1000;
  display: flex; align-items: center; justify-content: center;
  padding: 20px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 26%, transparent);
  backdrop-filter: blur(3px);
}
.gw-modal {
  width: min(570px, calc(100vw - 32px));
  max-height: min(86vh, 880px);
  display: flex; flex-direction: column;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 18px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent);
  outline: none;
}
.gw-modal.is-wide { width: min(840px, calc(100vw - 32px)); }
.gw-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 19px 20px 0; }
.gw-modal-head h2 { margin: 0; font-size: 17px; line-height: 1.4; font-weight: 680; letter-spacing: -.01em; }
.gw-modal-head p { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.3px; line-height: 1.65; }
.gw-modal-body { min-height: 0; overflow-y: auto; padding: 15px 20px 18px; scrollbar-width: thin; }
.gw-modal-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; padding: 13px 20px 16px; border-top: 1px solid var(--dsw-alias-border-l1); }
.gw-dialog-line { margin: 0 0 9px; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.75; }
.gw-dialog-line:last-child { margin-bottom: 0; }
.gw-form-stack { display: flex; flex-direction: column; gap: 14px; }
.gw-field-note { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; }
.gw-input-with-button { display: flex; align-items: stretch; gap: 8px; }
.gw-input-with-button .gw-input { flex: 1; min-width: 0; }
.gw-input-with-button .gw-btn { flex: none; }

.gw-toast {
  position: fixed; left: 50%; bottom: 24px; z-index: 1200;
  display: flex; align-items: flex-start; gap: 8px;
  width: max-content; max-width: min(680px, calc(100vw - 32px));
  padding: 10px 14px;
  transform: translateX(-50%);
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px;
  background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
  font-size: 12.8px; line-height: 1.55;
}
.gw-toast .gw-icon { margin-top: 1px; flex: none; }
.gw-toast-success .gw-icon { color: var(--dsw-alias-state-success-primary); }
.gw-toast-info .gw-icon { color: var(--dsw-alias-brand-primary); }
.gw-toast-warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 38%, var(--dsw-alias-border-l2)); }
.gw-toast-warn .gw-icon { color: var(--dsw-alias-state-warn-primary); }
.gw-toast-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, var(--dsw-alias-border-l2)); }
.gw-toast-error .gw-icon { color: var(--dsw-alias-state-error-primary); }

.gw-page-foot { display: flex; align-items: flex-start; justify-content: center; gap: 6px; padding-top: 6px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.6; text-align: center; }
.gw-page-foot .gw-icon { flex: none; margin-top: 2px; }

@media (max-width: 1160px) {
  .gw-layout { grid-template-columns: minmax(0, 1fr) 332px; gap: 16px; }
  .gw-guide-grid { grid-template-columns: 1fr 1fr; }
  .gw-guide-box.is-tip { grid-column: 1 / -1; }
  .gw-director-card { padding: 22px; }
}

@media (max-width: 1020px) {
  .gw-layout { grid-template-columns: 1fr; }
  .gw-side-col { position: static; max-height: none; overflow: visible; padding: 0; }
  .gw-hero { grid-template-columns: 1fr; gap: 22px; }
  .gw-route-board { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; gap: 12px 18px; }
  .gw-route-board-head { grid-column: 1 / -1; }
  .gw-route-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-column: 1 / -1; }
  .gw-home-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gw-home-steps li:last-child { grid-column: 1 / -1; }
  .gw-role-grid { grid-template-columns: 1fr; }
  .gw-role-card { display: grid; grid-template-columns: 36px minmax(0, 1fr); column-gap: 11px; align-items: center; }
  .gw-role-card-icon { grid-row: 1 / 3; }
  .gw-role-card h3 { margin: 0 0 3px; }
  .gw-role-card p { grid-column: 2; }
}

@media (max-width: 760px) {
  .gw-wrap { padding: 20px 16px 32px; }
  .gw-topbar { padding: 0 14px; gap: 8px; }
  .gw-brand-text small { display: none; }
  .gw-topbar-divider, .gw-topbar-dot { display: none; }
  .gw-project-path { max-width: 84vw; }
  .gw-project-grid { grid-template-columns: 1fr; }
  .gw-guide-grid { grid-template-columns: 1fr; }
  .gw-guide-box.is-tip { grid-column: auto; }
  .gw-director-top { align-items: flex-start; gap: 11px; }
  .gw-director-avatar { width: 40px; height: 40px; border-radius: 13px; }
  .gw-director-card { padding: 18px; }
  .gw-director-actions > .gw-btn { flex: 1 1 100%; }
  .gw-director-draft-list { grid-template-columns: 1fr; }
  .gw-role-grid { grid-template-columns: 1fr; }
  .gw-role-card { display: block; }
  .gw-role-card-icon { margin-bottom: 10px; }
  .gw-role-card h3 { margin: 0 0 5px; }
  .gw-home-steps { grid-template-columns: 1fr; }
  .gw-home-steps li:last-child { grid-column: auto; }
  .gw-wizard-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gw-wizard-step > span:last-child { white-space: normal; }
  .gw-choice-grid { grid-template-columns: 1fr; }
  .gw-team-flow { grid-template-columns: 1fr; }
  .gw-team-flow li:first-child { grid-column: auto; }
  .gw-roster-cards { grid-template-columns: 1fr; }
  .gw-row-grid { grid-template-columns: 1fr; }
  .gw-done-grid { grid-template-columns: 1fr; }
  .gw-project-progress { max-width: none; }
  .gw-stage-head h2 { font-size: 21px; }
  .gw-hero-title { font-size: 33px; }
  .gw-route-board { display: flex; }
  .gw-route-list { display: grid; grid-template-columns: 1fr; }
  .gw-card, .gw-guide { padding: 17px; }
  .gw-card-head { flex-wrap: wrap; }
  .gw-form-head-actions { margin-left: 47px; }
  .gw-form-foot { align-items: stretch; }
  .gw-form-foot-actions { width: 100%; }
  .gw-form-foot-actions > .gw-btn-primary { flex: 1; }
}

@media (max-width: 540px) {
  .gw-brand-text { display: none; }
  .gw-topbar-project { max-width: 110px; }
  .gw-team-chip span { display: none; }
  .gw-hero-title { font-size: 30px; }
  .gw-hero-desc { font-size: 14px; }
  .gw-hero-actions .gw-btn { flex: 1 1 100%; }
  .gw-route-board { display: none; }
  .gw-project-head h1 { font-size: 22px; }
  .gw-project-head { gap: 12px; }
  .gw-project-progress { min-width: 100%; max-width: none; }
  .gw-modal-backdrop { padding: 10px; align-items: flex-end; }
  .gw-modal { width: 100%; max-height: 90vh; border-radius: 18px 18px 14px 14px; }
  .gw-modal-head, .gw-modal-body, .gw-modal-foot { padding-left: 16px; padding-right: 16px; }
  .gw-input-with-button { flex-direction: column; }
  .gw-input-with-button .gw-btn { width: 100%; }
  .gw-wizard-foot { flex-wrap: wrap; }
  .gw-wizard-foot > .gw-btn { flex: 1 1 auto; }
  .gw-rail-item { flex-basis: 104px; min-width: 104px; }
  .gw-form-head-actions { margin-left: 0; }
  .gw-prompt-actions > .gw-btn { flex-basis: 100%; }
  .gw-toast { bottom: 14px; width: calc(100vw - 24px); max-width: calc(100vw - 24px); }
}
`.trim()
