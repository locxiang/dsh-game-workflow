/** Theme-aware styling for the always-available conversation progress surfaces. */

export const PROGRESS_CSS = `
.gwp-root, .gwp-root *, .gwp-header-btn, .gwp-header-btn * { box-sizing: border-box; }
.gwp-root {
  width: 100%; max-width: 100%; min-width: 0;
  height: 100%; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain;
  color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 13px;
  line-height: 1.6; padding: 18px 16px 28px;
  background: var(--dsw-alias-bg-base);
  scrollbar-width: thin;
}
.gwp-root button { font: inherit; }
.gwp-header-btn {
  display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
}
.gwp-header-btn:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-base)); }
.gwp-header-btn.is-open { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, var(--dsw-alias-bg-base)); }
.gwp-header-btn .gw-icon { flex: none; }
.gwp-head { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 15px; }
.gwp-head-main { min-width: 0; flex: 1; }
.gwp-eyebrow { display: flex; align-items: center; gap: 6px; margin: 0 0 4px; color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 650; letter-spacing: .08em; }
.gwp-title { margin: 0; font-size: 19px; line-height: 1.35; letter-spacing: -.015em; font-weight: 700; overflow-wrap: anywhere; }
.gwp-sync { display: inline-flex; align-items: center; gap: 5px; flex: none; margin-top: 1px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; white-space: nowrap; }
.gwp-sync::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); }
.gwp-iconbtn { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 29px; height: 29px; padding: 0; color: var(--dsw-alias-label-secondary); background: transparent; border: 1px solid transparent; border-radius: 8px; cursor: pointer; }
.gwp-iconbtn:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l1); }
.gwp-now { padding: 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); }
.gwp-now-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 11px; }
.gwp-step { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 99px; color: var(--dsw-alias-label-primary-inverted); background: var(--dsw-alias-brand-primary); font-size: 10.5px; font-weight: 700; letter-spacing: .01em; }
.gwp-phase { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.gwp-now-title { margin: 0; font-size: 16px; line-height: 1.45; font-weight: 680; }
.gwp-now-summary { margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.75; }
.gwp-track { display: flex; align-items: flex-start; gap: 0; margin: 15px 0 0; padding: 2px 0 0; }
.gwp-track-item { position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; gap: 5px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.2; text-align: center; }
.gwp-track-item::before { content: ''; position: absolute; top: 9px; right: 50%; width: 100%; height: 2px; background: var(--dsw-alias-border-l1); z-index: 0; }
.gwp-track-item:first-child::before { display: none; }
.gwp-track-dot { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-base); font-size: 9.5px; font-weight: 700; }
.gwp-track-item.is-passed .gwp-track-dot { color: var(--dsw-alias-label-primary-inverted); border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-primary); }
.gwp-track-item.is-passed::before, .gwp-track-item.is-current::before { background: var(--dsw-alias-state-success-primary); }
.gwp-track-item.is-current .gwp-track-dot { color: var(--dsw-alias-label-primary-inverted); border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-primary); }
.gwp-track-item.is-current > span:last-child { color: var(--dsw-alias-label-primary); font-weight: 650; }
.gwp-route { margin-top: 12px; border-top: 1px dashed var(--dsw-alias-border-l2); padding-top: 9px; }
.gwp-route > summary { display: flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; list-style: none; }
.gwp-route > summary::-webkit-details-marker { display: none; }
.gwp-route[open] > summary .gwp-chevron { transform: rotate(90deg); }
.gwp-chevron { transition: transform .15s ease; flex: none; }
.gwp-route-list { display: grid; gap: 7px; margin: 10px 0 0; }
.gwp-route-row { display: flex; align-items: flex-start; gap: 7px; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.gwp-route-row strong { color: var(--dsw-alias-label-primary); font-weight: 620; }
.gwp-route-row.is-current { color: var(--dsw-alias-label-primary); }
.gwp-route-mark { flex: none; width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; border: 1px solid var(--dsw-alias-border-l2); font-size: 9px; margin-top: 1px; }
.gwp-route-row.is-passed .gwp-route-mark { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.gwp-route-row.is-current .gwp-route-mark { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-inverted); }
.gwp-card { min-width: 0; overflow-wrap: anywhere; margin-top: 12px; padding: 13px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); }
.gwp-card.is-waiting { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-1)); }
.gwp-card.is-ai { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 38%, var(--dsw-alias-border-l1)); }
.gwp-card-head { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; margin: 0 0 7px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 650; letter-spacing: .04em; }
.gwp-card.is-waiting .gwp-card-head { color: var(--dsw-alias-label-primary); }
.gwp-card-title { margin: 0; font-size: 14px; line-height: 1.5; font-weight: 680; }
.gwp-card-text { margin: 6px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.75; overflow-wrap: anywhere; }
.gwp-user-list { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; }
.gwp-user-list li { position: relative; padding-left: 15px; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.7; }
.gwp-user-list li::before { content: ''; position: absolute; left: 2px; top: 8px; width: 4px; height: 4px; border-radius: 50%; background: var(--dsw-alias-brand-primary); }
.gwp-tip { margin: 9px 0 0; padding-top: 9px; border-top: 1px dashed var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.7; }
.gwp-draft-list { display: grid; gap: 8px; margin: 0; }
.gwp-draft-row { min-width: 0; padding: 9px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); }
.gwp-draft-row dt { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600; letter-spacing: .02em; }
.gwp-draft-row dd { margin: 4px 0 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.gwp-muted { color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.7; margin: 0; }
.gwp-roster { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.gwp-chip { display: inline-flex; align-items: center; padding: 3px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 99px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 1.5; }
.gwp-report-text { margin: 5px 0 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.75; white-space: pre-wrap; overflow-wrap: anywhere; }
.gwp-subhead { margin: 9px 0 2px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 650; }
.gwp-footer { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.gwp-footer > details > summary { color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; list-style: none; }
.gwp-footer > details > summary::-webkit-details-marker { display: none; }
.gwp-advanced { margin-top: 10px; padding: 11px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; background: var(--dsw-alias-bg-layer-1); }
.gwp-linkbtn { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; margin-top: 7px; padding: 6px 11px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); border-radius: 9px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
.gwp-linkbtn:hover { border-color: var(--dsw-alias-brand-primary); }
.gwp-empty { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 30px 22px; gap: 8px; }
.gwp-empty-icon { display: inline-flex; align-items: center; justify-content: center; width: 46px; height: 46px; border-radius: 15px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); margin-bottom: 3px; }
.gwp-empty h3 { margin: 0; font-size: 15px; font-weight: 680; }
.gwp-empty p { margin: 0; max-width: 32ch; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.75; }
.gwp-empty .gwp-linkbtn { margin-top: 8px; }
.gwp-action-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.gwp-actionbtn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 38px; padding: 8px 13px; border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 12.5px; font-weight: 650; line-height: 1.4; text-align: center; cursor: pointer;
  transition: transform .12s ease, background .12s ease, border-color .12s ease;
}
.gwp-actionbtn:hover:not(:disabled) { transform: translateY(-1px); border-color: var(--dsw-alias-brand-primary); }
.gwp-actionbtn:active:not(:disabled) { transform: translateY(0); }
.gwp-actionbtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.gwp-actionbtn:disabled { opacity: .55; cursor: wait; }
.gwp-actionbtn.is-primary { color: var(--dsw-alias-label-primary-inverted); background: var(--dsw-alias-brand-primary); border-color: transparent; }
.gwp-actionbtn.is-primary:hover:not(:disabled) { border-color: transparent; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary)); }
.gwp-actionbtn.is-secondary { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-base)); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l1)); }
.gwp-actionbtn.is-ghost { color: var(--dsw-alias-label-secondary); background: transparent; border-color: var(--dsw-alias-border-l1); }
.gwp-action-note { margin: 9px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.7; overflow-wrap: anywhere; }
.gwp-notice { margin-top: 11px; padding: 9px 11px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 12px; line-height: 1.7; overflow-wrap: anywhere; }
.gwp-notice.is-success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, var(--dsw-alias-bg-base)); }
.gwp-notice.is-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 50%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-base)); }
.gwp-btn-spinner { width: 12px; height: 12px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: gwp-spin .8s linear infinite; flex: none; }
.gwp-loop { margin: 1px 0 13px; padding: 11px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-base); }
.gwp-loop-title { margin: 0 0 8px; font-size: 12px; line-height: 1.5; font-weight: 680; }
.gwp-loop-flow { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 3px; }
.gwp-loop-part { display: inline-flex; align-items: center; gap: 4px; }
.gwp-loop-label { display: inline-flex; padding: 2px 7px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 99px; background: var(--dsw-alias-bg-layer-1); font-size: 10px; line-height: 1.65; white-space: nowrap; }
.gwp-loop-arrow { color: var(--dsw-alias-label-secondary); font-size: 10px; }
.gwp-loop-desc { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.7; }
.gwp-req-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 11px; }
.gwp-req-heading { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; min-width: 0; font-size: 12px; }
.gwp-count { color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 500; }
.gwp-minibtn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex: none; min-height: 27px; padding: 4px 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 10.5px; font-weight: 620; cursor: pointer; white-space: nowrap; }
.gwp-minibtn:hover { border-color: var(--dsw-alias-brand-primary); }
.gwp-minibtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.gwp-req-form { margin-top: 9px; padding: 11px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 11px; background: var(--dsw-alias-bg-base); }
.gwp-label { display: grid; gap: 5px; margin-bottom: 9px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600; }
.gwp-input, .gwp-textarea, .gwp-select { width: 100%; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; font-weight: 500; line-height: 1.6; }
.gwp-input { min-height: 35px; padding: 7px 9px; }
.gwp-textarea { min-height: 67px; padding: 7px 9px; resize: vertical; }
.gwp-input:focus, .gwp-textarea:focus, .gwp-select:focus { outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 65%, transparent); outline-offset: 1px; border-color: var(--dsw-alias-brand-primary); }
.gwp-input::placeholder, .gwp-textarea::placeholder { color: color-mix(in srgb, var(--dsw-alias-label-secondary) 78%, transparent); }
.gwp-input:disabled, .gwp-textarea:disabled, .gwp-select:disabled { opacity: .6; }
.gwp-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.gwp-selectwrap { display: grid; gap: 4px; min-width: 0; }
.gwp-field-label { color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600; }
.gwp-select { min-height: 34px; padding: 5px 7px; }
.gwp-form-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
.gwp-form-actions .gwp-actionbtn { min-height: 34px; padding: 6px 11px; font-size: 12px; }
.gwp-req-list { display: grid; gap: 6px; margin-top: 9px; max-height: 310px; overflow-y: auto; padding-right: 2px; scrollbar-width: thin; }
.gwp-req-item { min-width: 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); overflow: hidden; }
.gwp-req-item[open] { border-color: var(--dsw-alias-border-l2); }
.gwp-req-summary { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 6px; padding: 9px 9px; cursor: pointer; list-style: none; }
.gwp-req-summary::-webkit-details-marker { display: none; }
.gwp-priority { display: inline-flex; align-items: center; justify-content: center; min-width: 23px; padding: 1px 4px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 5px; color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.5; font-weight: 750; letter-spacing: .01em; }
.gwp-priority.is-P0 { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 42%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-base)); }
.gwp-priority.is-P1 { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 42%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, var(--dsw-alias-bg-base)); }
.gwp-req-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; }
.gwp-req-id { color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-variant-numeric: tabular-nums; }
.gwp-req-status { display: inline-flex; align-items: center; padding: 2px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 99px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.5; font-weight: 600; white-space: nowrap; }
.gwp-req-status.is-done { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, var(--dsw-alias-border-l1)); }
.gwp-req-status.is-review { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, var(--dsw-alias-border-l1)); }
.gwp-req-status.is-in_progress { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1)); }
.gwp-req-detail { margin: 0 9px 10px; padding-top: 9px; border-top: 1px dashed var(--dsw-alias-border-l2); }
.gwp-req-desc { margin: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.gwp-req-meta { display: flex; flex-wrap: wrap; gap: 4px 9px; margin-top: 7px; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.6; }
.gwp-req-link { color: var(--dsw-alias-label-primary); }
.gwp-req-empty { margin: 9px 0 0; padding: 11px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.7; }
.gwp-req-empty strong { display: block; margin-bottom: 2px; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 620; }
.gwp-req-empty p { margin: 0; }
.gwp-wo-block { margin-top: 14px; padding-top: 1px; border-top: 1px dashed var(--dsw-alias-border-l2); }
.gwp-wo-block .gwp-req-head { margin-top: 12px; }
.gwp-wo-block .gwp-req-head > .gw-icon { color: var(--dsw-alias-label-secondary); flex: none; }
.gwp-wo-note { margin: 6px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.65; }
.gwp-wo-list { display: grid; gap: 5px; margin-top: 9px; max-height: 190px; overflow-y: auto; padding-right: 2px; scrollbar-width: thin; }
.gwp-wo-row { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 7px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-base); font-size: 11px; }
.gwp-wo-row.is-current { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l1)); }
.gwp-wo-id { flex: none; color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 650; font-variant-numeric: tabular-nums; }
.gwp-wo-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-weight: 560; }
.gwp-wo-stage { flex: none; padding: 1px 5px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px; color: var(--dsw-alias-label-secondary); font-size: 9px; }
.gwp-wo-current { flex: none; color: var(--dsw-alias-label-primary); font-size: 9.5px; font-weight: 650; }
.gwp-wo-status { flex: none; display: inline-flex; padding: 2px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 99px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.5; font-weight: 600; white-space: nowrap; }
.gwp-wo-status.is-pending_approval, .gwp-wo-status.is-review { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, var(--dsw-alias-border-l1)); }
.gwp-wo-status.is-in_progress { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1)); }
.gwp-wo-status.is-passed { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, var(--dsw-alias-border-l1)); }
.gwp-wo-empty { margin-bottom: 0; }
.gwp-agent-count { margin-left: auto; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.5; font-weight: 500; letter-spacing: 0; }
.gwp-agent-source { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.65; }
.gwp-agent-list { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
.gwp-agent-row { min-width: 0; padding: 9px 10px 10px; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-border-l2); border-radius: 11px; background: var(--dsw-alias-bg-base); overflow-wrap: anywhere; }
.gwp-agent-row.is-running { border-left-color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 4%, var(--dsw-alias-bg-base)); }
.gwp-agent-row.is-idle { border-left-color: var(--dsw-alias-state-warn-primary); }
.gwp-agent-row.is-external { border-left-style: dashed; }
.gwp-agent-head { display: flex; align-items: flex-start; gap: 6px; min-width: 0; }
.gwp-agent-dot { flex: none; width: 7px; height: 7px; margin-top: 5px; border-radius: 50%; background: var(--dsw-alias-label-secondary); opacity: .55; }
.gwp-agent-dot.is-running { background: var(--dsw-alias-state-success-primary); opacity: 1; box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); }
.gwp-agent-dot.is-idle { background: var(--dsw-alias-state-warn-primary); opacity: 1; }
.gwp-agent-dot.is-external { background: transparent; outline: 1px dashed var(--dsw-alias-label-secondary); outline-offset: 1px; }
.gwp-agent-name { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.5; font-weight: 680; }
.gwp-agent-status { flex: none; margin-left: auto; padding: 1px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 99px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); font-size: 9.5px; line-height: 1.55; font-weight: 600; white-space: nowrap; }
.gwp-agent-status.is-running { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 48%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, var(--dsw-alias-bg-layer-1)); }
.gwp-agent-status.is-idle { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, var(--dsw-alias-bg-layer-1)); }
.gwp-agent-role { margin: 5px 0 0 13px; color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 1.6; font-weight: 650; }
.gwp-agent-duty { margin: 1px 0 0 13px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.65; }
.gwp-agent-duty.is-unregistered { font-style: italic; }
.gwp-agent-task { margin: 6px 0 0 13px; color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 1.65; }
.gwp-agent-task-label { margin-right: 2px; color: var(--dsw-alias-label-secondary); }
.gwp-agent-meta { display: flex; flex-wrap: wrap; gap: 2px 9px; margin: 4px 0 0 13px; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.6; }
.gwp-agent-meta span { min-width: 0; }
.gwp-agent-loading { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.7; }
.gwp-agent-empty, .gwp-agent-unavailable, .gwp-agent-error { margin-top: 8px; padding: 9px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); font-size: 11.5px; line-height: 1.65; }
.gwp-agent-empty strong, .gwp-agent-unavailable strong, .gwp-agent-error strong { display: block; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 650; }
.gwp-agent-empty p, .gwp-agent-unavailable p, .gwp-agent-error p { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); }
.gwp-agent-retry { opacity: .82; }
.gwp-agent-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 42%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, var(--dsw-alias-bg-base)); }
.gwp-agent-unavailable { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 38%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 5%, var(--dsw-alias-bg-base)); }
.gwp-agent-stale, .gwp-agent-warning { margin: 8px 0 0; padding: 6px 8px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, var(--dsw-alias-border-l1)); border-radius: 8px; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 5%, var(--dsw-alias-bg-base)); font-size: 10.5px; line-height: 1.65; }
.gwp-agent-help { margin-top: 10px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.65; }
.gwp-agent-help summary { cursor: pointer; }
.gwp-agent-help p { margin: 6px 0 0; }
.gwp-error { margin: 10px 16px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l1)); border-radius: 11px; color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-base)); font-size: 12px; }
.gwp-loading { display: flex; align-items: center; gap: 8px; padding: 22px 18px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.gwp-spinner { width: 15px; height: 15px; border: 2px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-brand-primary); border-radius: 50%; animation: gwp-spin .8s linear infinite; }
@keyframes gwp-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .gwp-spinner, .gwp-btn-spinner { animation: none; } .gwp-chevron, .gwp-actionbtn { transition: none; } }
@media (max-width: 430px) { .gwp-root { padding: 14px 12px 22px; } .gwp-title { font-size: 17px; } .gwp-track-item { font-size: 9px; } }

/* Studio visual refresh: a game-studio dashboard rather than a dense report. */
.gwp-root {
  --gwp-violet: #6c5ce7;
  --gwp-sky: #2795f5;
  --gwp-cyan: #0faebd;
  --gwp-mint: #2ebf8f;
  --gwp-gold: #e59a2f;
  --gwp-rose: #df6687;
  padding: 20px 18px 34px;
  background:
    radial-gradient(115% 48% at 104% -8%, color-mix(in srgb, var(--gwp-violet) 17%, transparent), transparent 70%),
    radial-gradient(85% 42% at -12% 2%, color-mix(in srgb, var(--gwp-cyan) 11%, transparent), transparent 72%),
    var(--dsw-alias-bg-base);
}
.gwp-head { align-items: center; gap: 8px; margin-bottom: 16px; padding: 0 2px; }
.gwp-eyebrow {
  display: inline-flex; width: fit-content; align-items: center; gap: 5px;
  margin: 0 0 6px; padding: 3px 9px 3px 7px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1));
  border-radius: 99px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent);
  color: var(--dsw-alias-label-primary); font-size: 9.5px; font-weight: 750; letter-spacing: .095em;
}
.gwp-eyebrow .gw-icon { color: var(--dsw-alias-brand-primary); }
.gwp-title { margin: 0; font-size: 25px; line-height: 1.2; font-weight: 780; letter-spacing: -.035em; }
.gwp-sync {
  padding: 4px 8px; border-radius: 99px; font-size: 10px; font-weight: 550;
  border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 76%, transparent);
}
.gwp-sync::before { width: 5px; height: 5px; box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent); }
.gwp-iconbtn {
  width: 32px; height: 32px; border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 74%, transparent);
  border-color: var(--dsw-alias-border-l1);
}
.gwp-now {
  position: relative; overflow: hidden; padding: 18px 18px 16px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1));
  border-radius: 21px;
  background:
    linear-gradient(142deg, color-mix(in srgb, var(--gwp-violet) 19%, var(--dsw-alias-bg-layer-1)) 0%, var(--dsw-alias-bg-layer-1) 49%, color-mix(in srgb, var(--gwp-cyan) 9%, var(--dsw-alias-bg-layer-1)) 100%);
  box-shadow: 0 20px 42px -34px color-mix(in srgb, var(--gwp-violet) 72%, transparent), inset 0 1px 0 color-mix(in srgb, #fff 20%, transparent);
}
.gwp-now::before {
  content: ''; position: absolute; inset: 0; pointer-events: none; opacity: .3;
  background-image: radial-gradient(color-mix(in srgb, var(--dsw-alias-label-primary) 19%, transparent) .8px, transparent 1.1px);
  background-size: 16px 16px;
  -webkit-mask-image: linear-gradient(112deg, transparent 12%, #000 96%);
  mask-image: linear-gradient(112deg, transparent 12%, #000 96%);
}
.gwp-now[data-index]::after {
  content: attr(data-index); position: absolute; top: -24px; right: 5px; pointer-events: none;
  color: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
  font-size: 108px; line-height: 1; font-weight: 820; letter-spacing: -.09em; font-variant-numeric: tabular-nums;
}
.gwp-now > * { position: relative; z-index: 1; }
.gwp-now-top { gap: 7px; margin-bottom: 9px; }
.gwp-step {
  padding: 5px 11px; font-size: 10.5px; font-weight: 760; letter-spacing: .015em;
  color: #fff; background: linear-gradient(135deg, #5144cf, #7a5be4);
  box-shadow: 0 8px 18px -9px rgba(83, 65, 208, .72);
}
.gwp-phase {
  padding: 3px 8px; border-radius: 99px; color: var(--dsw-alias-label-primary); font-size: 10.5px; font-weight: 550;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 52%, transparent);
}
.gwp-now-title { margin: 2px 0 0; font-size: 23px; line-height: 1.35; font-weight: 780; letter-spacing: -.025em; }
.gwp-now-summary { max-width: 43ch; margin-top: 7px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.68; }
.gwp-track { margin-top: 19px; padding-top: 1px; }
.gwp-track-item { gap: 6px; font-size: 9.5px; font-weight: 550; }
.gwp-track-item::before { top: 11px; height: 2px; background: color-mix(in srgb, var(--dsw-alias-border-l2) 72%, transparent); }
.gwp-track-dot {
  width: 24px; height: 24px; border-width: 1.5px; font-size: 9.5px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 90%, transparent);
}
.gwp-track-item.is-passed .gwp-track-dot {
  border-color: transparent; color: #fff;
  background: linear-gradient(135deg, var(--gwp-mint), #54d8b3);
  box-shadow: 0 5px 12px -8px color-mix(in srgb, var(--gwp-mint) 70%, transparent);
}
.gwp-track-item.is-passed::before, .gwp-track-item.is-current::before { background: linear-gradient(90deg, var(--gwp-mint), var(--dsw-alias-brand-primary)); }
.gwp-track-item.is-current .gwp-track-dot {
  border-color: transparent; color: #fff;
  background: linear-gradient(135deg, #5144cf, #7a5be4);
  box-shadow: 0 0 0 5px rgba(108, 92, 231, .22), 0 8px 18px -9px rgba(83, 65, 208, .76);
}
.gwp-track-item.is-current > span:last-child { color: var(--dsw-alias-label-primary); font-weight: 720; }
.gwp-route { margin-top: 15px; padding-top: 0; border-top: 0; }
.gwp-route > summary {
  display: inline-flex; align-items: center; gap: 4px; width: fit-content; padding: 4px 9px 4px 7px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent); border-radius: 9px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 52%, transparent);
  font-size: 10.5px; font-weight: 550;
}
.gwp-route-list {
  margin-top: 10px; padding: 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 75%, transparent);
  border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent);
}
.gwp-card {
  margin-top: 14px; padding: 15px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 19px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--dsw-alias-bg-layer-2) 27%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1));
  box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 8%, transparent), 0 12px 28px -28px color-mix(in srgb, #000 46%, transparent);
}
.gwp-card.is-waiting, .gwp-card.is-ai { position: relative; overflow: hidden; }
.gwp-card.is-waiting {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1));
  background: linear-gradient(138deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 67%);
}
.gwp-card.is-ai {
  border-color: color-mix(in srgb, var(--gwp-gold) 35%, var(--dsw-alias-border-l1));
  background: linear-gradient(138deg, color-mix(in srgb, var(--gwp-gold) 12%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 69%);
}
.gwp-card.is-waiting::before, .gwp-card.is-ai::before {
  content: ''; position: absolute; left: 0; top: 17px; bottom: 17px; width: 3px; border-radius: 0 4px 4px 0;
  background: linear-gradient(180deg, var(--dsw-alias-brand-primary), var(--gwp-violet));
}
.gwp-card.is-ai::before { background: linear-gradient(180deg, var(--gwp-gold), var(--gwp-rose)); }
.gwp-card-head {
  gap: 8px; margin-bottom: 9px; color: var(--dsw-alias-label-secondary);
  font-size: 10.5px; font-weight: 700; letter-spacing: .065em;
}
.gwp-card-head > .gw-icon {
  flex: none; width: 27px; height: 27px; padding: 6px; border-radius: 9px; color: var(--dsw-alias-brand-primary);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-base));
}
.gwp-card.is-ai .gwp-card-head { color: var(--dsw-alias-label-primary); }
.gwp-card.is-ai .gwp-card-head > .gw-icon { color: var(--gwp-gold); border-color: color-mix(in srgb, var(--gwp-gold) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 10%, var(--dsw-alias-bg-base)); }
.gwp-card-title { margin-top: 1px; font-size: 15.5px; line-height: 1.45; font-weight: 760; letter-spacing: -.01em; }
.gwp-card-text { margin-top: 5px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.68; }
.gwp-action-row { gap: 8px; margin-top: 13px; }
.gwp-actionbtn { border-radius: 11px; }
.gwp-actionbtn.is-primary {
  border-color: transparent; color: #fff;
  background: linear-gradient(135deg, #5144cf, #7a5be4);
  box-shadow: 0 8px 18px -12px rgba(83, 65, 208, .72);
}
.gwp-actionbtn.is-primary:hover:not(:disabled) { background: linear-gradient(135deg, #463bbd, #6d50d9); }
.gwp-action-note, .gwp-tip { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.gwp-tip { border-top-style: solid; border-top-color: color-mix(in srgb, var(--dsw-alias-border-l2) 65%, transparent); }
.gwp-notice { border-radius: 12px; }
.gwp-section-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 8px 10px; margin: 0 0 12px; }
.gwp-section-titlewrap { display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1; }
.gwp-section-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.gwp-section-title { margin: 0; color: var(--dsw-alias-label-primary); font-size: 15px; line-height: 1.35; font-weight: 760; letter-spacing: -.012em; }
.gwp-section-sub { color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.48; }
.gwp-icon-tile, .gwp-fold-icon {
  flex: none; display: inline-flex; align-items: center; justify-content: center; color: #fff;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.26), 0 7px 16px -11px rgba(37, 24, 102, .8);
}
.gwp-icon-tile { width: 34px; height: 34px; border-radius: 12px; }
.gwp-fold-icon { width: 27px; height: 27px; border-radius: 9px; }
.gwp-icon-tile.is-violet, .gwp-fold-icon.is-violet { background: linear-gradient(135deg, #6255db, #a074ff); }
.gwp-icon-tile.is-cyan, .gwp-fold-icon.is-cyan { background: linear-gradient(135deg, #0a91a6, #2bcbd1); }
.gwp-icon-tile.is-sky, .gwp-fold-icon.is-sky { background: linear-gradient(135deg, #1c7fd6, #50b6ff); }
.gwp-icon-tile.is-mint, .gwp-fold-icon.is-mint { background: linear-gradient(135deg, #188f74, #44d5a7); }
.gwp-icon-tile.is-gold, .gwp-fold-icon.is-gold { background: linear-gradient(135deg, #c77a16, #f1b354); }
.gwp-icon-tile.is-rose, .gwp-fold-icon.is-rose { background: linear-gradient(135deg, #c54b71, #f2779a); }
.gwp-live-team {
  background:
    radial-gradient(90% 60% at 100% 0%, color-mix(in srgb, var(--gwp-violet) 10%, transparent), transparent 72%),
    var(--dsw-alias-bg-layer-1);
}
.gwp-agent-count {
  flex: none; margin-left: auto; padding: 4px 9px; border-radius: 99px; white-space: nowrap;
  border: 1px solid color-mix(in srgb, var(--gwp-violet) 27%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--gwp-violet) 8%, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary); font-size: 10px; font-weight: 650; line-height: 1.45; letter-spacing: 0;
}
.gwp-agent-list { gap: 8px; margin-top: 0; }
.gwp-agent-row {
  padding: 0; overflow: hidden; border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 88%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 88%, var(--dsw-alias-bg-layer-2));
  transition: border-color .16s ease, background .16s ease, box-shadow .16s ease;
}
.gwp-agent-row.is-running {
  border-color: color-mix(in srgb, var(--gwp-mint) 31%, var(--dsw-alias-border-l1));
  background: linear-gradient(112deg, color-mix(in srgb, var(--gwp-mint) 10%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base) 64%);
}
.gwp-agent-row.is-idle { border-color: color-mix(in srgb, var(--gwp-gold) 28%, var(--dsw-alias-border-l1)); }
.gwp-agent-row.is-external { border-style: dashed; }
.gwp-agent-row[open] {
  border-color: color-mix(in srgb, var(--gwp-violet) 32%, var(--dsw-alias-border-l1));
  box-shadow: 0 12px 22px -22px color-mix(in srgb, var(--gwp-violet) 68%, transparent);
}
.gwp-agent-summary { display: flex; align-items: flex-start; gap: 10px; padding: 11px 11px 10px; cursor: pointer; list-style: none; }
.gwp-agent-summary::-webkit-details-marker { display: none; }
.gwp-agent-avatar {
  position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center;
  width: 36px; height: 36px; border-radius: 12px; color: #fff;
  font-size: 10.5px; line-height: 1; font-weight: 800; letter-spacing: .045em;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.28), 0 8px 15px -11px rgba(37,24,102,.86);
}
.gwp-agent-avatar.is-tone-0 { background: linear-gradient(135deg, #5a52dc, #9b72ff); }
.gwp-agent-avatar.is-tone-1 { background: linear-gradient(135deg, #068ea2, #2bc7c2); }
.gwp-agent-avatar.is-tone-2 { background: linear-gradient(135deg, #ce7a13, #f4b04d); color: #281604; }
.gwp-agent-avatar.is-tone-3 { background: linear-gradient(135deg, #bd4c7d, #f37e98); }
.gwp-agent-orbit {
  position: absolute; right: -2px; bottom: -2px; width: 11px; height: 11px; border-radius: 50%;
  border: 2px solid var(--dsw-alias-bg-base); background: var(--dsw-alias-label-secondary);
}
.gwp-agent-orbit.is-running { background: var(--gwp-mint); box-shadow: 0 0 0 3px color-mix(in srgb, var(--gwp-mint) 22%, transparent); }
.gwp-agent-orbit.is-idle { background: var(--gwp-gold); }
.gwp-agent-orbit.is-external { background: var(--dsw-alias-bg-base); border-color: var(--dsw-alias-label-secondary); border-style: dashed; }
.gwp-agent-main { display: flex; flex: 1; flex-direction: column; min-width: 0; gap: 1px; }
.gwp-agent-topline { display: flex; align-items: center; gap: 7px; min-width: 0; }
.gwp-agent-name {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--dsw-alias-label-primary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
  font-size: 11.5px; line-height: 1.55; font-weight: 700; letter-spacing: -.015em;
}
.gwp-agent-status {
  margin-left: auto; flex: none; padding: 2px 7px; border-radius: 99px; font-size: 9px; font-weight: 650; line-height: 1.5;
  color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 82%, transparent);
}
.gwp-agent-status.is-running { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--gwp-mint) 42%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 13%, var(--dsw-alias-bg-base)); }
.gwp-agent-status.is-idle { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--gwp-gold) 42%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 11%, var(--dsw-alias-bg-base)); }
.gwp-agent-role { margin: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.55; font-weight: 640; }
.gwp-agent-duty {
  display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden;
  margin: 1px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.6; font-weight: 400;
}
.gwp-agent-duty.is-unregistered { font-style: italic; opacity: .9; }
.gwp-agent-task {
  display: flex; align-items: flex-start; gap: 6px; min-width: 0; margin: 6px 0 0; padding: 5px 8px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 76%, transparent); border-radius: 9px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 28%, transparent);
  color: var(--dsw-alias-label-primary); font-size: 10.5px; line-height: 1.55; font-weight: 500;
}
.gwp-agent-row.is-running .gwp-agent-task { border-color: color-mix(in srgb, var(--gwp-mint) 24%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 8%, var(--dsw-alias-bg-base)); }
.gwp-agent-task-label { flex: none; color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 600; line-height: 1.72; }
.gwp-agent-task-text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-width: 0; }
.gwp-agent-expand { flex: none; margin-top: 10px; color: var(--dsw-alias-label-secondary); transition: transform .16s ease; }
.gwp-agent-row[open] .gwp-agent-expand { transform: rotate(180deg); }
.gwp-agent-more {
  display: grid; gap: 6px; margin: 0 11px 11px 57px; padding-top: 10px;
  border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent);
  color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.65;
}
.gwp-agent-more p { margin: 0; }
.gwp-agent-more p.is-unregistered { font-style: italic; }
.gwp-agent-meta-label { margin-right: 5px; color: var(--dsw-alias-label-primary); font-weight: 650; }
.gwp-agent-meta { gap: 5px 9px; margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.55; }
.gwp-agent-mode { padding: 1px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; background: var(--dsw-alias-bg-layer-1); }
.gwp-agent-session { font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9px; word-break: break-all; opacity: .82; }
.gwp-agent-empty, .gwp-agent-unavailable, .gwp-agent-error { margin-top: 2px; padding: 12px; border-radius: 12px; }
.gwp-agent-empty { border-style: dashed; border-color: var(--dsw-alias-border-l2); background: color-mix(in srgb, var(--dsw-alias-bg-base) 74%, transparent); }
.gwp-agent-empty strong, .gwp-agent-unavailable strong, .gwp-agent-error strong { font-size: 12px; }
.gwp-agent-empty p, .gwp-agent-unavailable p, .gwp-agent-error p { font-size: 11px; line-height: 1.62; }
.gwp-agent-stale, .gwp-agent-warning { margin-top: 9px; border-radius: 9px; }
.gwp-agent-help { margin-top: 10px; padding-top: 9px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 70%, transparent); font-size: 10px; }
.gwp-agent-help summary { display: inline-flex; align-items: center; gap: 4px; color: var(--dsw-alias-label-secondary); font-weight: 550; }
.gwp-req-board {
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--gwp-cyan) 4%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 42%);
}
.gwp-minibtn { min-height: 30px; padding: 5px 10px; border-radius: 10px; font-size: 10.5px; font-weight: 650; }
.gwp-minibtn.is-add {
  color: #fff; border-color: transparent;
  background: linear-gradient(135deg, #5144cf, #7a5be4);
  box-shadow: 0 7px 16px -11px rgba(83, 65, 208, .78);
}
.gwp-minibtn.is-add:hover { border-color: transparent; filter: brightness(1.08); }
.gwp-minibtn.is-add[aria-expanded="true"] {
  color: var(--dsw-alias-label-secondary); background: transparent; border-color: var(--dsw-alias-border-l2); box-shadow: none;
}
.gwp-loop {
  position: relative; overflow: hidden; margin: 0 0 12px; padding: 12px 12px 11px;
  border: 1px solid color-mix(in srgb, var(--gwp-violet) 19%, var(--dsw-alias-border-l1)); border-radius: 14px;
  background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-violet) 8%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-cyan) 6%, var(--dsw-alias-bg-base)));
}
.gwp-loop-title { margin: 0 0 9px; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.4; font-weight: 720; letter-spacing: -.005em; }
.gwp-loop-flow { gap: 4px 2px; }
.gwp-loop-part { gap: 3px; }
.gwp-loop-part.is-step-1 { --gwp-step: var(--gwp-violet); }
.gwp-loop-part.is-step-2 { --gwp-step: var(--gwp-sky); }
.gwp-loop-part.is-step-3 { --gwp-step: var(--gwp-cyan); }
.gwp-loop-part.is-step-4 { --gwp-step: var(--gwp-gold); }
.gwp-loop-part.is-step-5 { --gwp-step: var(--gwp-mint); }
.gwp-loop-label { padding: 3px 7px; border-radius: 8px; border-color: color-mix(in srgb, var(--gwp-step) 28%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-step) 10%, var(--dsw-alias-bg-base)); font-size: 10px; font-weight: 620; line-height: 1.45; }
.gwp-loop-arrow { color: var(--dsw-alias-label-secondary); font-size: 14px; line-height: 1; font-weight: 700; opacity: .65; }
.gwp-loop-desc { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.58; }
.gwp-req-form { margin-top: 1px; padding: 13px; border-radius: 14px; border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l1)); background: var(--dsw-alias-bg-base); }
.gwp-label { gap: 5px; margin-bottom: 10px; font-size: 11px; font-weight: 620; }
.gwp-input, .gwp-textarea, .gwp-select { border-radius: 10px; background: var(--dsw-alias-bg-layer-1); font-size: 12px; }
.gwp-input { min-height: 38px; padding: 8px 10px; }
.gwp-textarea { min-height: 68px; padding: 8px 10px; }
.gwp-select { min-height: 36px; }
.gwp-form-row { gap: 9px; }
.gwp-form-actions { gap: 8px; margin-top: 11px; }
.gwp-form-actions .gwp-actionbtn { min-height: 36px; padding: 7px 12px; font-size: 12px; border-radius: 10px; }
.gwp-req-list { gap: 7px; margin-top: 11px; max-height: none; overflow: visible; padding-right: 0; }
.gwp-req-item { position: relative; border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 84%, var(--dsw-alias-bg-layer-2)); box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 5%, transparent); }
.gwp-req-item.is-in_progress { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l1)); }
.gwp-req-item.is-review { border-color: color-mix(in srgb, var(--gwp-gold) 30%, var(--dsw-alias-border-l1)); }
.gwp-req-item.is-done { border-color: color-mix(in srgb, var(--gwp-mint) 25%, var(--dsw-alias-border-l1)); }
.gwp-req-item[open] { border-color: color-mix(in srgb, var(--gwp-violet) 30%, var(--dsw-alias-border-l1)); }
.gwp-req-summary { gap: 7px; padding: 10px; }
.gwp-priority { min-width: 25px; padding: 2px 5px; border-radius: 6px; font-size: 9px; font-weight: 800; line-height: 1.45; }
.gwp-req-title { font-size: 12px; font-weight: 620; }
.gwp-req-id { font-size: 9px; opacity: .82; }
.gwp-req-status { padding: 2px 7px; font-size: 9px; border-radius: 99px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 72%, transparent); }
.gwp-req-detail { margin: 0 10px 11px; padding-top: 10px; }
.gwp-req-desc { font-size: 11.5px; line-height: 1.68; }
.gwp-req-meta { gap: 4px 8px; margin-top: 8px; font-size: 9.5px; }
.gwp-req-empty { border-radius: 12px; }
.gwp-wo-block { margin-top: 16px; padding-top: 2px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent); }
.gwp-wo-head { display: flex; align-items: center; gap: 8px; margin: 12px 0 9px; color: var(--dsw-alias-label-primary); }
.gwp-wo-head .gwp-fold-icon { width: 27px; height: 27px; border-radius: 9px; }
.gwp-wo-heading { color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.4; font-weight: 720; letter-spacing: -.005em; }
.gwp-wo-head .gwp-count { font-size: 10px; font-weight: 550; }
.gwp-wo-list { gap: 6px; margin-top: 0; max-height: none; overflow: visible; padding-right: 0; }
.gwp-wo-row {
  position: relative; gap: 6px; min-height: 36px; padding: 8px 9px 8px 23px; border-radius: 11px;
  border-color: color-mix(in srgb, var(--dsw-alias-border-l1) 88%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 84%, var(--dsw-alias-bg-layer-2));
}
.gwp-wo-row::before { content: ''; position: absolute; left: 9px; top: 50%; width: 6px; height: 6px; margin-top: -3px; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 58%, transparent); }
.gwp-wo-row.is-current { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 31%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-base)); }
.gwp-wo-row.is-current::before { background: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent); }
.gwp-wo-id { font-size: 9px; opacity: .88; }
.gwp-wo-title { font-size: 11px; font-weight: 570; }
.gwp-wo-stage { border-radius: 6px; background: var(--dsw-alias-bg-layer-1); font-size: 9px; }
.gwp-wo-current { padding: 1px 5px; border-radius: 6px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-size: 9px; }
.gwp-wo-status { font-size: 9px; }
.gwp-fold-card { padding: 0; overflow: hidden; border-radius: 14px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, transparent); box-shadow: none; }
.gwp-fold-summary { display: flex; align-items: center; gap: 9px; padding: 10px 12px; cursor: pointer; list-style: none; }
.gwp-fold-summary::-webkit-details-marker { display: none; }
.gwp-fold-summary:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 34%, transparent); }
.gwp-fold-title { flex: 1; min-width: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.45; font-weight: 640; }
.gwp-fold-badge { flex: none; min-width: 21px; padding: 1px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 99px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.5; font-weight: 600; text-align: center; }
.gwp-fold-chevron { flex: none; color: var(--dsw-alias-label-secondary); transition: transform .16s ease; }
.gwp-fold-card[open] .gwp-fold-chevron { transform: rotate(180deg); }
.gwp-fold-body { padding: 0 12px 12px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent); }
.gwp-fold-body > .gwp-muted:first-child { padding-top: 10px; }
.gwp-fold-body .gwp-roster { margin-top: 9px; }
.gwp-draft-list { gap: 6px; }
.gwp-draft-row { border-color: var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-base); }
.gwp-footer { margin-top: 18px; padding-top: 12px; border-top-color: color-mix(in srgb, var(--dsw-alias-border-l1) 84%, transparent); }
@media (max-width: 430px) {
  .gwp-root { padding: 16px 12px 26px; }
  .gwp-title { font-size: 22px; }
  .gwp-now { padding: 15px 14px 14px; border-radius: 18px; }
  .gwp-now-title { font-size: 21px; }
  .gwp-card { padding: 13px; border-radius: 17px; }
  .gwp-agent-summary { gap: 8px; padding: 10px 9px; }
  .gwp-agent-avatar { width: 32px; height: 32px; border-radius: 11px; }
  .gwp-agent-more { margin-left: 50px; }
  .gwp-card-head > .gw-icon { width: 25px; height: 25px; padding: 5px; }
}
@media (prefers-reduced-motion: reduce) {
  .gwp-agent-row, .gwp-agent-expand, .gwp-fold-chevron, .gwp-minibtn { transition: none; }
}
`
