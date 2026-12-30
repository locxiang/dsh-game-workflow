/**
 * Studio board: a compact cockpit for studio-mode projects only.
 *
 * Shows the G2 style baseline (real style frames, the user picks one), the
 * stack recommendation, the vertical-slice queue, git/safety state and the
 * user-owned per-slice accept/rework decision. Classic projects never see it;
 * classic hero copy and actions in progress.ts stay intact.
 */

import { React, h, useState } from '../runtime'
import { request } from '../api'
import { tf } from '../helpers'
import { Icon } from './icons'
import type { ProjectView, StudioDiscovery, StudioRecommendation, StudioSlice, StudioStackCandidate, StudioView } from '../../shared/contract'

type Translate = (key: string, vars?: Record<string, string>) => string

type Notice = { kind: 'success' | 'error'; text: string }
type StatusTone = 'ok' | 'wait' | 'neutral' | 'ai' | 'warn'

const STACK_SHORT: Record<string, string> = { phaser: 'Phaser 3', three: 'Three.js', pixi: 'PixiJS' }

/** Scoped styles for the Studio board. Appended after PROGRESS_CSS inside .gwp-root. */
export const STUDIO_CSS = `
.gwp-studio { position: relative; overflow: hidden; }
.gwp-studio::before { content: ''; position: absolute; inset: 0 0 auto; height: 3px; background: linear-gradient(90deg, #6c5ce7, #2795f5 55%, #0faebd); opacity: .85; }
.gwp-stu-badge { display: inline-flex; align-items: center; gap: 4px; flex: none; max-width: 100%; padding: 3px 8px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 700; letter-spacing: .03em; white-space: nowrap; line-height: 1.4; }
.gwp-stu-badge > svg { flex: none; }
.gwp-stu-badge.is-ok { color: color-mix(in srgb, var(--gwp-violet) 76%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-violet) 30%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base)); }
.gwp-stu-badge.is-wait { color: color-mix(in srgb, var(--gwp-cyan) 80%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-cyan) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 9%, var(--dsw-alias-bg-base)); }
.gwp-stu-badge.is-mode { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--gwp-violet) 30%, var(--dsw-alias-border-l1)); background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-violet) 13%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-cyan) 10%, var(--dsw-alias-bg-base))); }
.gwp-stu-badge.is-mode > svg { color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); }
.gwp-head-tags { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; min-width: 0; }
.gwp-head-tags .gwp-eyebrow { margin-bottom: 0; }

.gwp-stu-block { margin-top: 12px; min-width: 0; }
.gwp-stu-block + .gwp-stu-block { padding-top: 12px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); }
.gwp-stu-blockhead { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; margin-bottom: 8px; }
.gwp-stu-kicker { display: inline-flex; align-items: center; gap: 5px; margin: 0; padding: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 760; letter-spacing: .015em; line-height: 1.4; white-space: nowrap; }
.gwp-stu-kicker > svg { flex: none; color: var(--gwp-violet); }
.gwp-stu-state { display: inline-flex; align-items: center; gap: 4px; min-width: 0; max-width: 68%; padding: 2.5px 8px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent); color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 650; line-height: 1.35; }
.gwp-stu-state > svg { flex: none; }
.gwp-stu-state-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwp-stu-state.is-ok { color: color-mix(in srgb, var(--gwp-mint) 74%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-mint) 32%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 8%, var(--dsw-alias-bg-base)); }
.gwp-stu-state.is-wait { color: color-mix(in srgb, var(--gwp-cyan) 80%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-cyan) 36%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 9%, var(--dsw-alias-bg-base)); }
.gwp-stu-state.is-ai { color: color-mix(in srgb, var(--gwp-violet) 78%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-violet) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base)); }

/* Style frames */
.gwp-stu-frames { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 9px; align-items: stretch; }
.gwp-stu-frame { position: relative; display: flex; flex-direction: column; min-width: 0; padding: 0; overflow: hidden; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 88%, transparent); border-radius: 13px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); text-align: left; cursor: pointer; transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
.gwp-root .gwp-stu-frame:disabled { cursor: default; }
.gwp-root .gwp-stu-frame:disabled:not(.is-selected) { opacity: .72; }
.gwp-stu-frame:hover:not(:disabled) { transform: translateY(-1px); border-color: color-mix(in srgb, var(--gwp-violet) 55%, var(--dsw-alias-border-l1)); box-shadow: 0 10px 20px -16px rgba(70, 59, 189, .65); }
.gwp-stu-frame:focus-visible { outline: 2px solid var(--gwp-violet); outline-offset: 2px; }
.gwp-stu-frame.is-selected { border-color: var(--gwp-violet); box-shadow: 0 0 0 2px color-mix(in srgb, var(--gwp-violet) 28%, transparent), 0 12px 22px -16px rgba(70, 59, 189, .7); }
.gwp-stu-frame-media { position: relative; display: block; aspect-ratio: 16 / 10; width: 100%; overflow: hidden; background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-violet) 12%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-cyan) 13%, var(--dsw-alias-bg-base))); }
.gwp-stu-frame-img { display: block; width: 100%; height: 100%; object-fit: cover; }
.gwp-stu-frame-fallback { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; width: 100%; height: 100%; padding: 8px; box-sizing: border-box; color: var(--dsw-alias-label-secondary); text-align: center; }
.gwp-stu-frame-path { display: -webkit-box; max-width: 100%; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9px; line-height: 1.45; word-break: break-all; }
.gwp-stu-frame-check { position: absolute; top: 7px; right: 7px; display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; background: linear-gradient(135deg, #5144cf, #7a5be4); color: #fff; box-shadow: 0 0 0 2px var(--dsw-alias-bg-layer-1), 0 4px 10px -4px rgba(50, 36, 160, .65); }
.gwp-stu-frame-foot { display: flex; align-items: center; justify-content: space-between; gap: 5px; min-width: 0; padding: 6px 8px 7px; }
.gwp-stu-frame-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10.5px; font-weight: 650; line-height: 1.4; }
.gwp-stu-frame-tag { flex: none; color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 700; line-height: 1.4; }
.gwp-stu-empty { display: flex; align-items: flex-start; gap: 7px; padding: 10px 11px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 90%, transparent); border-radius: 11px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; }
.gwp-stu-empty > svg { flex: none; margin-top: 1px; opacity: .8; }
.gwp-stu-hint { display: flex; align-items: flex-start; gap: 5px; margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-stu-hint > svg { flex: none; margin-top: 2px; color: var(--gwp-cyan); }
.gwp-stu-busyline { display: flex; align-items: center; gap: 6px; margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; }

/* Stack */
.gwp-stu-stack { min-width: 0; padding: 10px 11px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-violet) 7%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--dsw-alias-bg-base) 88%, transparent) 55%, color-mix(in srgb, var(--gwp-cyan) 6%, var(--dsw-alias-bg-base))); }
.gwp-stu-stack-top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; min-width: 0; }
.gwp-stu-stack-name { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 720; line-height: 1.4; letter-spacing: -.005em; overflow-wrap: anywhere; }
.gwp-stu-stack-mini { display: inline-flex; align-items: center; gap: 3px; flex: none; padding: 1.5px 6px; border-radius: 99px; color: color-mix(in srgb, var(--gwp-mint) 76%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-mint) 9%, transparent); font-size: 9px; font-weight: 700; line-height: 1.4; white-space: nowrap; }
.gwp-stu-stack-reason { display: -webkit-box; margin: 5px 0 0; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-stu-stack-other { display: flex; align-items: flex-start; gap: 5px; margin: 6px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.5; overflow-wrap: anywhere; }
.gwp-stu-stack-other > svg { flex: none; margin-top: 1px; color: var(--gwp-gold); }

/* Slice queue */
.gwp-stu-bar { height: 5px; margin: 0 0 10px; border-radius: 99px; background: color-mix(in srgb, var(--dsw-alias-border-l1) 48%, transparent); overflow: hidden; }
.gwp-stu-bar-fill { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #6c5ce7, #2795f5 60%, #0faebd); transition: width .35s ease; }
.gwp-stu-slice-notice { margin: 0 0 9px; font-size: 11px; line-height: 1.6; }
.gwp-stu-slices { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.gwp-stu-slice { min-width: 0; }
.gwp-stu-slice.is-active { position: relative; padding: 11px 11px 12px; border-radius: 15px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 34%, var(--dsw-alias-border-l1)); background: linear-gradient(155deg, color-mix(in srgb, var(--gwp-violet) 11%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--dsw-alias-bg-base) 90%, transparent) 48%, color-mix(in srgb, var(--gwp-cyan) 8%, var(--dsw-alias-bg-base))); box-shadow: 0 12px 26px -22px rgba(66, 52, 180, .55); }
.gwp-stu-slice.is-active::before { content: ''; position: absolute; top: 0; left: 14px; right: 14px; height: 2px; border-radius: 0 0 4px 4px; background: linear-gradient(90deg, #6c5ce7, #2795f5 60%, #0faebd); opacity: .85; }
.gwp-stu-slice.is-active.is-accepted { border-color: color-mix(in srgb, var(--gwp-mint) 38%, var(--dsw-alias-border-l1)); background: linear-gradient(155deg, color-mix(in srgb, var(--gwp-mint) 9%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--dsw-alias-bg-base) 92%, transparent)); }
.gwp-stu-slice.is-active.is-accepted::before { background: linear-gradient(90deg, #2ebf8f, #0faebd); }
.gwp-stu-slice.is-active.is-rework { border-color: color-mix(in srgb, var(--gwp-gold) 40%, var(--dsw-alias-border-l1)); }
.gwp-stu-slice.is-active.is-rework::before { background: linear-gradient(90deg, #e59a2f, #df6687); }
.gwp-stu-slice-head { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 7px; min-width: 0; }
.gwp-stu-slice-kicker { flex: none; color: color-mix(in srgb, var(--gwp-violet) 78%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 760; letter-spacing: .09em; line-height: 1.4; }
.gwp-stu-slice-id { flex: none; padding: 1px 5px; border-radius: 5px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9px; font-weight: 650; line-height: 1.5; letter-spacing: .01em; }
.gwp-stu-status { display: inline-flex; align-items: center; gap: 3px; flex: none; padding: 2px 7px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 74%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 700; line-height: 1.4; white-space: nowrap; }
.gwp-stu-status > svg { flex: none; }
.gwp-stu-slice-head > .gwp-stu-status { margin-left: auto; }
.gwp-stu-status.is-review { color: color-mix(in srgb, var(--gwp-violet) 82%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-violet) 36%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 10%, var(--dsw-alias-bg-base)); }
.gwp-stu-status.is-working { color: color-mix(in srgb, var(--gwp-cyan) 82%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-cyan) 36%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 9%, var(--dsw-alias-bg-base)); }
.gwp-stu-status.is-accepted { color: color-mix(in srgb, var(--gwp-mint) 76%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-mint) 36%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 9%, var(--dsw-alias-bg-base)); }
.gwp-stu-status.is-rework { color: color-mix(in srgb, var(--gwp-gold) 72%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-gold) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 10%, var(--dsw-alias-bg-base)); }
.gwp-stu-slice-title { display: block; margin: 4px 0 0; color: var(--dsw-alias-label-primary); font-size: 13.5px; font-weight: 760; line-height: 1.42; letter-spacing: -.005em; overflow-wrap: anywhere; }
.gwp-stu-slice-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 7px; margin-top: 5px; min-width: 0; }
.gwp-stu-round { color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 650; line-height: 1.4; white-space: nowrap; }
.gwp-stu-vtag { display: inline-flex; align-items: center; gap: 3px; padding: 1.5px 6px; border-radius: 99px; border: 1px solid transparent; font-size: 9px; font-weight: 700; line-height: 1.4; white-space: nowrap; }
.gwp-stu-vtag.is-verified { color: color-mix(in srgb, var(--gwp-mint) 78%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-mint) 9%, transparent); border-color: color-mix(in srgb, var(--gwp-mint) 26%, transparent); }
.gwp-stu-vtag.is-unverified { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-bg-base) 60%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); }
.gwp-stu-playable { margin: 6px 0 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 550; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-stu-playable.is-small { margin-top: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.gwp-stu-note { display: flex; align-items: flex-start; gap: 6px; margin-top: 7px; padding: 6px 8px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--gwp-gold) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 7%, var(--dsw-alias-bg-base)); font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-stu-note > strong { flex: none; color: color-mix(in srgb, var(--gwp-gold) 70%, var(--dsw-alias-label-primary)); font-size: 9.5px; font-weight: 760; line-height: 1.7; white-space: nowrap; }
.gwp-stu-note > span { min-width: 0; color: var(--dsw-alias-label-primary); }
.gwp-stu-facts { display: flex; flex-direction: column; gap: 4px; margin: 8px 0 0; padding: 0; min-width: 0; }
.gwp-stu-fact { display: flex; align-items: flex-start; gap: 6px; min-width: 0; }
.gwp-stu-fact dt, .gwp-stu-factlabel { flex: none; width: 46px; margin: 0; padding: 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 600; line-height: 1.65; letter-spacing: .01em; }
.gwp-stu-fact dd { flex: 1; min-width: 0; margin: 0; color: var(--dsw-alias-label-primary); font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-stu-fact dd code { display: inline-block; max-width: 100%; padding: 1px 5px; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 74%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 74%, transparent); color: var(--dsw-alias-label-primary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9.5px; line-height: 1.5; white-space: normal; word-break: break-all; overflow-wrap: anywhere; }
.gwp-stu-muted { color: var(--dsw-alias-label-secondary); font-size: 10px; }
.gwp-stu-modules { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 4px; margin-top: 7px; min-width: 0; }
.gwp-stu-modules > .gwp-stu-factlabel { line-height: 1.8; }
.gwp-stu-module { padding: 1.5px 6px; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--gwp-cyan) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 7%, transparent); color: var(--dsw-alias-label-primary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.gwp-stu-more { margin-top: 8px; padding-top: 7px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); min-width: 0; }
.gwp-stu-more > summary { display: flex; align-items: center; gap: 4px; width: fit-content; max-width: 100%; list-style: none; cursor: pointer; color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 650; line-height: 1.5; }
.gwp-stu-more > summary::-webkit-details-marker { display: none; }
.gwp-stu-more > summary:hover { color: var(--dsw-alias-label-primary); }
.gwp-stu-more > summary:focus-visible { outline: 2px solid var(--gwp-violet); outline-offset: 2px; border-radius: 5px; }
.gwp-stu-more-chev { flex: none; transition: transform .18s ease; }
.gwp-stu-more[open] .gwp-stu-more-chev { transform: rotate(90deg); }
.gwp-stu-more-row { display: flex; align-items: flex-start; gap: 6px; margin-top: 6px; min-width: 0; }
.gwp-stu-more-row > p { flex: 1; min-width: 0; margin: 0; color: var(--dsw-alias-label-primary); font-size: 10.5px; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-stu-verify { margin: 6px 0 0; padding-left: 19px; color: var(--dsw-alias-label-primary); font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-stu-verify li { margin: 2px 0; padding-left: 1px; }
.gwp-stu-verify li::marker { color: color-mix(in srgb, var(--gwp-violet) 72%, var(--dsw-alias-label-secondary)); font-size: 9.5px; font-weight: 700; }

/* Decision */
.gwp-stu-decision { margin-top: 10px; padding: 9px 9px 10px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 28%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 6%, var(--dsw-alias-bg-base)); min-width: 0; }
.gwp-stu-decision-head { display: flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-primary); font-size: 10.5px; font-weight: 760; line-height: 1.4; }
.gwp-stu-decision-head > svg { flex: none; color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); }
.gwp-stu-decision-note { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-stu-decision-row { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; }
.gwp-root .gwp-stu-decision-btn { flex: 1 1 118px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; padding: 8px 9px; font-size: 11.5px; font-weight: 650; line-height: 1.35; white-space: nowrap; }
.gwp-stu-decision .gwp-notice { margin-top: 8px; font-size: 11px; line-height: 1.6; }

/* Collapsed rows */
.gwp-stu-slice.is-row { border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 58%, transparent); overflow: hidden; }
.gwp-stu-slice.is-row.is-accepted { background: color-mix(in srgb, var(--gwp-mint) 4%, var(--dsw-alias-bg-base)); }
.gwp-stu-slice.is-row.is-review { border-color: color-mix(in srgb, var(--gwp-violet) 26%, var(--dsw-alias-border-l1)); }
.gwp-stu-row-summary { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 8px 9px; list-style: none; cursor: pointer; }
.gwp-stu-row-summary::-webkit-details-marker { display: none; }
.gwp-stu-row-summary:hover { background: color-mix(in srgb, var(--gwp-violet) 5%, transparent); }
.gwp-stu-row-summary:focus-visible { outline: 2px solid var(--gwp-violet); outline-offset: -2px; border-radius: 10px; }
.gwp-stu-row-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 650; line-height: 1.4; }
.gwp-stu-row-chev { flex: none; color: var(--dsw-alias-label-secondary); transition: transform .18s ease; }
.gwp-stu-slice.is-row[open] .gwp-stu-row-chev { transform: rotate(180deg); }
.gwp-stu-row-body { padding: 0 9px 10px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); min-width: 0; }
.gwp-stu-row-body > .gwp-stu-playable { margin-top: 8px; }
.gwp-stu-row-body > .gwp-stu-vtag { display: inline-flex; margin-top: 7px; }

/* Git / safety */
.gwp-stu-git { margin-top: 13px; padding-top: 11px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); min-width: 0; }
.gwp-stu-git-head { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 7px; min-width: 0; }
.gwp-stu-git-ico { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 22px; height: 22px; border-radius: 8px; background: color-mix(in srgb, var(--gwp-cyan) 12%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-cyan) 80%, var(--dsw-alias-label-primary)); }
.gwp-stu-git-head > .gwp-stu-kicker { gap: 0; }
.gwp-stu-git-pill { display: inline-flex; align-items: center; gap: 3px; flex: none; padding: 2px 7px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 700; line-height: 1.4; white-space: nowrap; }
.gwp-stu-git-pill > svg { flex: none; }
.gwp-stu-git-head > .gwp-stu-git-pill { margin-left: auto; }
.gwp-stu-git-pill.is-ok { color: color-mix(in srgb, var(--gwp-mint) 76%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-mint) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 9%, var(--dsw-alias-bg-base)); }
.gwp-stu-git-pill.is-warn { color: color-mix(in srgb, var(--gwp-gold) 72%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-gold) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 9%, var(--dsw-alias-bg-base)); }
.gwp-stu-git-line { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; margin-top: 8px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.5; }
.gwp-stu-branch { flex: none; max-width: 100%; padding: 1.5px 6px; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--gwp-cyan) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 7%, transparent); color: var(--dsw-alias-label-primary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9.5px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
.gwp-stu-hash { flex: none; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9.5px; font-weight: 600; line-height: 1.5; }
.gwp-stu-commit { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 10.5px; }
.gwp-stu-git-base { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 7px; margin-top: 7px; min-width: 0; }
.gwp-stu-git-range { color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9px; line-height: 1.5; white-space: nowrap; }
.gwp-stu-git-note { display: flex; align-items: flex-start; gap: 5px; margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-stu-git-note > svg { flex: none; margin-top: 1px; color: var(--gwp-violet); }

@media (max-width: 380px) {
  .gwp-stu-slice.is-active { padding: 10px 9px 11px; }
  .gwp-stu-decision { padding: 8px; }
  .gwp-stu-fact dt, .gwp-stu-factlabel { width: 42px; }
  .gwp-stu-frame-foot { padding: 5px 7px 6px; }
  .gwp-stu-row-summary { gap: 5px; padding: 7px 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .gwp-stu-frame, .gwp-stu-bar-fill, .gwp-stu-more-chev, .gwp-stu-row-chev { transition: none; }
}

/* Discovery-first onboarding */
.gwp-stu-open { margin-bottom: 11px; padding: 11px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 28%, var(--dsw-alias-border-l1)); background: linear-gradient(145deg, color-mix(in srgb, var(--gwp-violet) 10%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-cyan) 5%, var(--dsw-alias-bg-base))); }
.gwp-stu-open-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 7px; }
.gwp-stu-open-title { margin: 0; font-size: 12.5px; font-weight: 760; letter-spacing: -.01em; }
.gwp-stu-open-progress { margin-left: auto; padding: 2px 7px; border-radius: 99px; color: color-mix(in srgb, var(--gwp-violet) 68%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-violet) 12%, transparent); font-size: 9.5px; font-weight: 700; }
.gwp-stu-open-note { margin: 0 0 8px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.6; }
.gwp-stu-open-answers { display: flex; flex-wrap: wrap; gap: 5px; margin: 0 0 8px; }
.gwp-stu-open-answer { display: inline-flex; align-items: baseline; gap: 4px; max-width: 100%; padding: 3px 7px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 74%, transparent); font-size: 9.5px; line-height: 1.5; overflow-wrap: anywhere; }
.gwp-stu-open-answer b { flex: none; color: var(--dsw-alias-label-secondary); font-weight: 600; }
.gwp-stu-open-question { padding: 9px 10px; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 80%, transparent); border-left: 3px solid var(--gwp-cyan); }
.gwp-stu-open-question > span { display: block; margin-bottom: 3px; color: var(--gwp-cyan); font-size: 9px; font-weight: 760; letter-spacing: .06em; }
.gwp-stu-open-question p { margin: 0; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-primary); }
.gwp-stu-open-wait { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.6; }
.gwp-stu-open-chosen { display: flex; align-items: flex-start; gap: 7px; padding: 9px 10px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--gwp-mint) 34%, transparent); background: color-mix(in srgb, var(--gwp-mint) 9%, var(--dsw-alias-bg-base)); }
.gwp-stu-open-chosen > svg { flex: none; margin-top: 2px; color: var(--gwp-mint); }
.gwp-stu-open-chosen strong { display: block; font-size: 11.5px; }
.gwp-stu-open-chosen span { display: block; margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; }
.gwp-stu-open-cands { display: flex; flex-direction: column; gap: 7px; margin-top: 8px; }
.gwp-stu-open-cand { min-width: 0; padding: 9px 10px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.gwp-stu-open-cand.is-rec { border-color: color-mix(in srgb, var(--gwp-violet) 38%, var(--dsw-alias-border-l1)); background: linear-gradient(140deg, color-mix(in srgb, var(--gwp-violet) 6%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base)); }
.gwp-stu-open-cand-top { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin-bottom: 4px; }
.gwp-stu-open-cand-name { font-size: 11.5px; font-weight: 740; line-height: 1.45; color: var(--dsw-alias-label-primary); }
.gwp-stu-open-rec { padding: 1px 6px; border-radius: 99px; color: color-mix(in srgb, var(--gwp-violet) 70%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-violet) 12%, transparent); font-size: 9px; font-weight: 700; }
.gwp-stu-open-reason { margin: 0 0 6px; color: var(--dsw-alias-label-primary); font-size: 10.5px; line-height: 1.6; overflow-wrap: anywhere; }
.gwp-stu-open-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px; margin: 0 0 5px; font-size: 9.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-stu-open-meta b { flex: none; color: var(--dsw-alias-label-secondary); font-weight: 650; }
.gwp-stu-open-comp { display: inline-flex; flex-wrap: wrap; gap: 3px; }
.gwp-stu-open-comp span { padding: 1px 5px; border-radius: 5px; background: color-mix(in srgb, var(--gwp-sky) 10%, transparent); color: color-mix(in srgb, var(--gwp-sky) 76%, var(--dsw-alias-label-primary)); }
.gwp-stu-open-tradeoff { margin: 0 0 7px; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-stu-open-btn { width: 100%; justify-content: center; min-height: 30px; font-size: 11px; }
.gwp-stu-open-foot { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.55; }
.gwp-stu-open-fold { margin-top: 7px; }
.gwp-stu-open-fold > summary { color: var(--dsw-alias-label-secondary); font-size: 10px; cursor: pointer; }
`

export function isStudioProject(project: ProjectView): boolean {
  return Boolean(project.studio)
}

function studioCopy(t: Translate, key: string, fallback: string): string {
  const value = t(key)
  return value && value !== key ? value : fallback
}

export function studioStageTitle(t: Translate, stageId: string, fallback: string): string {
  return studioCopy(t, `studio.stage.${stageId}.title`, fallback)
}

export function studioStageTagline(t: Translate, stageId: string, fallback: string): string {
  return studioCopy(t, `studio.stage.${stageId}.tagline`, fallback)
}

export function studioStageShort(t: Translate, stageId: string, fallback: string): string {
  return studioCopy(t, `studio.stage.${stageId}.short`, fallback)
}

/** The slice waiting for the user's own playtest (drives the pending card + decision buttons). */
export function studioReviewSlice(project: ProjectView): StudioSlice | null {
  const studio = project.studio
  if (!studio) return null
  return (studio.slices || []).find((slice) => slice.status === 'review') || null
}

/** The slice currently in the user's hands: review first, then rework / working; null once all are accepted. */
export function activeStudioSlice(project: ProjectView): StudioSlice | null {
  return project.studio ? pickActiveSlice(project.studio) : null
}

interface StyleFrame {
  /** Original index inside the G2 styleFrames rows (used by the asset route). */
  index: number
  label: string
  path: string
  imageUrl: string
}

function styleFramesOf(project: ProjectView): StyleFrame[] {
  const stage = project.stages.find((item) => item.id === 'G2')
  const field = stage?.fields.find((item) => item.key === 'styleFrames')
  const rows = Array.isArray(field?.value) ? (field.value as unknown as Array<Record<string, unknown> | null>) : []
  const frames: StyleFrame[] = []
  rows.forEach((row, index) => {
    if (!row || typeof row !== 'object') return
    const label = typeof row.a === 'string' ? row.a.trim() : (typeof row.label === 'string' ? row.label.trim() : '')
    const path = typeof row.b === 'string' ? row.b.trim() : (typeof row.path === 'string' ? row.path.trim() : '')
    const imageUrl = typeof row.imageUrl === 'string' ? row.imageUrl.trim() : ''
    if (!label && !path && !imageUrl) return
    frames.push({ index, label, path, imageUrl })
  })
  return frames
}

/** Same-route owner-only GET (returns image bytes); imageUrl on a row wins if the server ever adds one. */
function frameSrc(project: ProjectView, frame: StyleFrame): string {
  if (frame.imageUrl) return frame.imageUrl
  if (!project.path) return ''
  return `/api/game-workflow?asset=style&path=${encodeURIComponent(project.path)}&index=${frame.index}`
}

function shortHash(value: string | null | undefined): string {
  const text = String(value ?? '').trim()
  return text ? text.slice(0, 7) : ''
}

function sameCommit(a: string, b: string): boolean {
  const x = a.trim()
  const y = b.trim()
  if (!x || !y) return false
  if (x === y) return true
  return Math.min(x.length, y.length) >= 7 && (x.startsWith(y) || y.startsWith(x))
}

function stackShort(id: string | null | undefined): string {
  return (id && STACK_SHORT[id]) || String(id || '—')
}

function stackLabel(id: string, rec: StudioRecommendation | null): string {
  if (rec && rec.stack === id && rec.label) return rec.label
  return stackShort(id)
}

function sliceStatusLabel(t: Translate, status: string): string {
  return studioCopy(t, `studio.sliceStatus.${status}`, status)
}

function verifiedState(slice: StudioSlice): 'verified' | 'unverified' | null {
  if (slice.status === 'planned') return null
  // Optional fields (server may add them later): verified?: boolean, verifiedAt?: string, verification?: { passed?: boolean }.
  const raw = slice as unknown as { verified?: unknown; verifiedAt?: unknown; verification?: unknown }
  if (typeof raw.verified === 'boolean') return raw.verified ? 'verified' : 'unverified'
  if (slice.status !== 'accepted') return null
  if (!raw.verification && !raw.verifiedAt) return null
  if (raw.verification && typeof raw.verification === 'object' && (raw.verification as { passed?: unknown }).passed === false) return 'unverified'
  return 'verified'
}

function pickActiveSlice(studio: StudioView): StudioSlice | null {
  const slices = studio.slices || []
  if (studio.activeSliceId) {
    const active = slices.find((slice) => slice.id === studio.activeSliceId)
    if (active) return active
  }
  return slices.find((slice) => slice.status === 'review')
    || slices.find((slice) => slice.status === 'rework')
    || slices.find((slice) => slice.status === 'working')
    || slices.find((slice) => slice.status !== 'accepted')
    || null
}

function EmptyHint({ icon, text }: { icon: string; text: string }) {
  return h('div', { className: 'gwp-stu-empty' }, h(Icon, { name: icon, size: 15 }), h('span', null, text))
}

function SliceFacts({ slice, t }: { slice: StudioSlice; t: Translate }) {
  return h('dl', { className: 'gwp-stu-facts' },
    h('div', { className: 'gwp-stu-fact' },
      h('dt', null, t('studio.sliceScene')),
      h('dd', null, slice.testScene
        ? h('code', null, slice.testScene)
        : h('span', { className: 'gwp-stu-muted' }, t('studio.sliceNoScene')))),
    h('div', { className: 'gwp-stu-fact' },
      h('dt', null, t('studio.sliceCommands')),
      h('dd', null, slice.testCommands
        ? h('code', null, slice.testCommands)
        : h('span', { className: 'gwp-stu-muted' }, t('studio.sliceNoCommands')))))
}

function ModulesRow({ modules, t }: { modules: string[]; t: Translate }) {
  if (!modules || modules.length === 0) return null
  return h('div', { className: 'gwp-stu-modules' },
    h('span', { className: 'gwp-stu-factlabel' }, t('studio.sliceModules')),
    modules.map((item, index) => h('span', { key: `${item}-${index}`, className: 'gwp-stu-module' }, item)))
}

function VerifyList({ slice, t }: { slice: StudioSlice; t: Translate }) {
  const items = Array.isArray(slice.verify) ? slice.verify.filter((item) => Boolean(item && String(item).trim())) : []
  if (items.length === 0) return null
  return h('ol', { className: 'gwp-stu-verify', 'aria-label': t('studio.sliceMorePlain') },
    items.map((item, index) => h('li', { key: index }, item)))
}

function StyleFrameCard({
  frame, project, selected, selectable, busy, onChoose, t,
}: {
  frame: StyleFrame
  project: ProjectView
  selected: boolean
  selectable: boolean
  busy: boolean
  onChoose: (frame: StyleFrame) => void
  t: Translate
}) {
  const [failed, setFailed] = useState(false)
  const src = frameSrc(project, frame)
  const label = frame.label || tf(t, 'studio.frameName', { index: String(frame.index + 1) })
  const disabled = busy || selected || !selectable
  const fallback = frame.path || label
  return h('button', {
    type: 'button',
    className: `gwp-stu-frame${selected ? ' is-selected' : ''}`,
    disabled,
    'aria-pressed': selected,
    'aria-label': tf(t, selected ? 'studio.styleChosenLabel' : 'studio.chooseStyleAria', { label }),
    title: frame.path ? `${label} · ${frame.path}` : label,
    onClick: () => { onChoose(frame) },
  },
    h('span', { className: 'gwp-stu-frame-media' },
      !failed && src
        ? h('img', {
          className: 'gwp-stu-frame-img', src, alt: label, loading: 'lazy', draggable: false,
          onError: () => { setFailed(true) },
        })
        : h('span', { className: 'gwp-stu-frame-fallback' },
          h(Icon, { name: 'image', size: 18 }),
          h('span', { className: 'gwp-stu-frame-path' }, fallback)),
      selected ? h('span', { className: 'gwp-stu-frame-check', 'aria-hidden': true }, h(Icon, { name: 'check', size: 11 })) : null),
    h('span', { className: 'gwp-stu-frame-foot' },
      h('span', { className: 'gwp-stu-frame-label' }, label),
      selected ? h('span', { className: 'gwp-stu-frame-tag' }, t('studio.stackChosen')) : null))
}

/**
 * Studio board. Classic projects render nothing. User actions only:
 * POST {action:'studioUser', op:'chooseStyle', path, index} and
 * POST {action:'sliceDecision', path, decision:'accept'|'rework'};
 * both return `{project, message?}` through the owner-only route.
 */
const DISCOVERY_KEYS = ['referenceGames', 'dimension', 'visualStyle', 'platform', 'techPreference'] as const
type DiscoveryKey = typeof DISCOVERY_KEYS[number]

function discoveryAnswer(t: Translate, discovery: StudioDiscovery, key: DiscoveryKey): string {
  if (key === 'referenceGames') return discovery.referenceGames || ''
  if (key === 'visualStyle') return discovery.visualStyle || ''
  if (key === 'dimension') return discovery.dimension ? t(`studio.openDimension.${discovery.dimension}`) : ''
  if (key === 'platform') return discovery.platform ? t(`studio.openPlatform.${discovery.platform}`) : ''
  return discovery.techPreferenceNote.trim() || (discovery.techPreference ? t(`studio.openTech.${discovery.techPreference}`) : '')
}

export function StudioBoard({ project, onProject, reload, t }: {
  project: ProjectView
  onProject?: (project: ProjectView) => void
  reload?: () => void
  t: Translate
}) {
  const [busy, setBusy] = useState('')
  const [styleNotice, setStyleNotice] = useState<Notice | null>(null)
  const [decisionNotice, setDecisionNotice] = useState<Notice | null>(null)
  const [openNotice, setOpenNotice] = useState<Notice | null>(null)
  const studio = project.studio
  if (!studio) return null

  const stageId = project.currentStage
  const frames = styleFramesOf(project)
  const g2 = project.stages.find((stage) => stage.id === 'G2')
  const g2Passed = g2?.status === 'passed'
  const g1 = project.stages.find((stage) => stage.id === 'G1')
  const g1Passed = g1?.status === 'passed'
  const styleChoice = studio.styleChoice || null
  const canChooseStyle = stageId === 'G2' && !g2Passed && !project.completed
  const inDecideStage = stageId === 'G3' || stageId === 'G4'
  const slices = studio.slices || []
  const active = pickActiveSlice(studio)
  const accepted = slices.filter((slice) => slice.status === 'accepted').length
  const total = slices.length
  const pct = total > 0 ? Math.round((accepted / total) * 100) : 0
  const showDecision = Boolean(active && active.status === 'review' && inDecideStage)
  const stack = studio.stack || null
  const rec = studio.recommendation || null
  const discovery = studio.discovery || null
  const canChooseStack = stageId === 'G1' && !g1Passed && !studio.scaffoldedAt && !project.completed
  const chosenLabel = stack ? stackLabel(stack.id, rec) : ''
  const recLabel = rec ? (rec.label || stackShort(rec.stack)) : ''
  const git = studio.git || null
  const gitAvailable = Boolean(git && git.available)
  const changed = git?.changedPaths || []
  const changedCount = changed.length
  const headShort = shortHash(git?.head)
  // Slice baseline while iterating; otherwise compare HEAD against the G0 baseline commit.
  const baseline = String(studio.activeSliceBase || studio.gitBaseline || '')
  const baselineShort = shortHash(baseline)

  const showStyleBlock = frames.length > 0 || canChooseStyle || Boolean(styleChoice) || stageId === 'G2' || (!discovery && stageId === 'G1')
  const showStackBlock = !discovery
    ? (Boolean(stack) || Boolean(rec) || stageId === 'G2')
    : (Boolean(stack) || stageId === 'G2')
  const showSlicesBlock = total > 0 || stageId === 'G2' || stageId === 'G3' || stageId === 'G4' || (!discovery && stageId === 'G1')

  function applyResult(result: any) {
    if (result?.project && onProject) {
      onProject(result.project)
      return
    }
    reload?.()
  }

  async function chooseStyle(frame: StyleFrame) {
    if (busy || !canChooseStyle) return
    setBusy('style')
    setStyleNotice(null)
    try {
      const result: any = await request({ action: 'studioUser', op: 'chooseStyle', path: project.path, index: frame.index })
      applyResult(result)
      const label = frame.label || tf(t, 'studio.frameName', { index: String(frame.index + 1) })
      // Server messages are written for the AI director; show the user their own confirmation copy.
      setStyleNotice({ kind: 'success', text: tf(t, 'studio.styleChosenNotice', { label }) })
    } catch (err) {
      setStyleNotice({ kind: 'error', text: `${t('studio.actionError')}${err instanceof Error ? err.message : String(err)}` })
    } finally {
      setBusy('')
    }
  }

  async function chooseStack(candidate: StudioStackCandidate) {
    if (busy || !canChooseStack) return
    setBusy(`stack-${candidate.id}`)
    setOpenNotice(null)
    try {
      const result: any = await request({ action: 'studioUser', op: 'chooseStack', path: project.path, stack: candidate.id })
      applyResult(result)
      setOpenNotice({ kind: 'success', text: tf(t, 'studio.openChosenNotice', { label: candidate.label }) })
    } catch (err) {
      setOpenNotice({ kind: 'error', text: `${t('studio.actionError')}${err instanceof Error ? err.message : String(err)}` })
    } finally {
      setBusy('')
    }
  }

  /** What the user should do next after accepting, derived from the project the server returned. */
  function acceptFollowUp(nextProject: ProjectView | undefined, id: string): string {
    const nextStage = nextProject?.currentStage || stageId
    if (nextStage !== 'G3' && nextStage !== 'G4') return t('studio.acceptFollowUpG5')
    if (stageId === 'G3') {
      if (nextStage === 'G4') return t('studio.acceptFollowUpG3next')
      const g3 = nextProject?.stages.find((stage) => stage.id === 'G3')
      return g3?.readiness?.confirmable ? t('studio.acceptFollowUpPassG3') : t('studio.acceptFollowUpG3')
    }
    const g4 = nextProject?.stages.find((stage) => stage.id === 'G4')
    const nextActive = nextProject ? activeStudioSlice(nextProject) : null
    if (nextActive && nextActive.id !== id && nextActive.status !== 'review' && nextActive.status !== 'accepted') {
      return g4?.workOrder && !g4.approved ? t('studio.acceptFollowUpApprove') : t('studio.acceptFollowUpNext')
    }
    const remaining = slices.filter((slice) => slice.id !== id && slice.status !== 'accepted').length
    if (remaining === 0) {
      return g4?.readiness?.confirmable ? t('studio.acceptFollowUpAll') : t('studio.acceptFollowUpAllTidy')
    }
    return t('studio.acceptFollowUpNext')
  }

  async function decideSlice(decision: 'accept' | 'rework') {
    if (busy || !active || !showDecision) return
    setBusy(decision)
    setDecisionNotice(null)
    try {
      const result: any = await request({ action: 'sliceDecision', path: project.path, decision })
      const id = active.id
      applyResult(result)
      let text = tf(t, decision === 'accept' ? 'studio.acceptNotice' : 'studio.reworkNotice', { id })
      text += ` ${decision === 'accept'
        ? acceptFollowUp(result?.project as ProjectView | undefined, id)
        : t('studio.reworkFollowUp')}`
      setDecisionNotice({ kind: 'success', text })
    } catch (err) {
      setDecisionNotice({ kind: 'error', text: `${t('studio.actionError')}${err instanceof Error ? err.message : String(err)}` })
    } finally {
      setBusy('')
    }
  }

  // ---- Style block -------------------------------------------------------
  let styleState: { tone: StatusTone; icon: string; text: string }
  if (styleChoice) {
    const label = styleChoice.label || tf(t, 'studio.frameName', { index: String(Number(styleChoice.index || 0) + 1) })
    styleState = { tone: 'ok', icon: 'check', text: tf(t, 'studio.styleChosenLabel', { label }) }
  } else if (g2Passed) {
    styleState = { tone: 'ok', icon: 'check', text: t('studio.stylePassed') }
  } else if (canChooseStyle) {
    styleState = { tone: 'wait', icon: 'target', text: t('studio.stylePending') }
  } else if (stageId === 'G1') {
    styleState = { tone: 'neutral', icon: 'clock', text: t('studio.styleLater') }
  } else {
    styleState = { tone: 'neutral', icon: 'lock', text: t('studio.styleLocked') }
  }
  const emptyFramesText = stageId === 'G1'
    ? t('studio.styleEmptyG1')
    : stageId === 'G2'
      ? t('studio.styleEmptyG2')
      : t('studio.styleEmptyLater')
  const styleBlock = h('div', { className: 'gwp-stu-block' },
    h('div', { className: 'gwp-stu-blockhead' },
      h('h4', { className: 'gwp-stu-kicker' }, h(Icon, { name: 'image', size: 12 }), t('studio.styleTitle')),
      h('span', { className: `gwp-stu-state is-${styleState.tone}` },
        h(Icon, { name: styleState.icon, size: 10 }),
        h('span', { className: 'gwp-stu-state-text' }, styleState.text))),
    frames.length > 0
      ? h('div', { className: 'gwp-stu-frames', role: 'group', 'aria-label': t('studio.styleTitle') },
        frames.map((frame) => {
          const selected = Boolean(styleChoice && (styleChoice.index === frame.index || (styleChoice.path && frame.path && styleChoice.path === frame.path)))
          return h(StyleFrameCard, {
            key: frame.index, frame, project, selected, selectable: canChooseStyle, busy: busy === 'style', onChoose: (picked: StyleFrame) => { void chooseStyle(picked) }, t,
          })
        }))
      : h(EmptyHint, { icon: 'image', text: emptyFramesText }),
    canChooseStyle && frames.length > 0
      ? h('p', { className: 'gwp-stu-hint' }, h(Icon, { name: 'target', size: 11 }), t('studio.styleChooseHint'))
      : null,
    busy === 'style'
      ? h('p', { className: 'gwp-stu-busyline', role: 'status' }, h('span', { className: 'gwp-btn-spinner', 'aria-hidden': true }), t('studio.styleBusy'))
      : null,
    styleNotice
      ? h('div', { className: `gwp-notice is-${styleNotice.kind}`, role: styleNotice.kind === 'error' ? 'alert' : 'status' }, styleNotice.text)
      : null)

  // ---- Stack block -------------------------------------------------------
  const stackName = chosenLabel || recLabel
  const stackReason = stack?.reason || rec?.reason || ''
  let stackHint = ''
  if (!stack) {
    stackHint = stageId === 'G2'
      ? t('studio.stackHintG2')
      : (g2Passed || stageId === 'G3' || stageId === 'G4' || stageId === 'G5' || stageId === 'G6' || stageId === 'G7')
        ? t('studio.stackHintMissing')
        : t('studio.stackHintG1')
  }
  const stackBlock = h('div', { className: 'gwp-stu-block' },
    h('div', { className: 'gwp-stu-blockhead' },
      h('h4', { className: 'gwp-stu-kicker' }, h(Icon, { name: 'folder', size: 12 }), t('studio.stackTitle')),
      stack
        ? h('span', { className: 'gwp-stu-state is-ok' }, h(Icon, { name: 'check', size: 10 }), h('span', { className: 'gwp-stu-state-text' }, t('studio.stackChosen')))
        : rec
          ? h('span', { className: 'gwp-stu-state is-ai' }, h(Icon, { name: 'sparkles', size: 10 }), h('span', { className: 'gwp-stu-state-text' }, t('studio.stackRecommended')))
          : h('span', { className: 'gwp-stu-state is-neutral' }, h(Icon, { name: 'clock', size: 10 }), h('span', { className: 'gwp-stu-state-text' }, t('studio.stackPending')))),
    stackName
      ? h('div', { className: 'gwp-stu-stack' },
        h('div', { className: 'gwp-stu-stack-top' },
          h('span', { className: 'gwp-stu-stack-name' }, stackName),
          stack && rec && stack.id === rec.stack
            ? h('span', { className: 'gwp-stu-stack-mini' }, h(Icon, { name: 'check', size: 9 }), t('studio.stackMatch'))
            : null),
        stackReason
          ? h('p', { className: 'gwp-stu-stack-reason', title: stackReason }, stackReason)
          : null,
        stack && rec && stack.id !== rec.stack
          ? h('p', { className: 'gwp-stu-stack-other' },
            h(Icon, { name: 'sparkles', size: 10 }),
            h('span', null, tf(t, 'studio.stackRecOther', { label: stackShort(rec.stack) })))
          : null)
      : null,
    stackHint ? h('p', { className: 'gwp-stu-hint' }, h(Icon, { name: 'message', size: 11 }), stackHint) : null)

  // ---- Discovery-first onboarding -----------------------------------------
  let discoveryBlock = null
  // Keep the interview/shortlist open until the owner has actually chosen.
  // Feature-packet projects legitimately stay on G1 until release, so stage
  // alone is not a safe condition for hiding onboarding.
  if (discovery && stageId === 'G1' && !g1Passed && !project.completed && (!discovery.completedAt || !stack)) {
    const answered = DISCOVERY_KEYS.map((key) => ({ key, value: discoveryAnswer(t, discovery, key) }))
    const doneCount = answered.filter((item) => Boolean(item.value)).length
    const nextKey = answered.find((item) => !item.value)?.key
    const proposal = discovery.proposal || null
    const chosenId = stack?.id || null
    const chosenCandidate = proposal?.candidates.find((candidate) => candidate.id === chosenId) || null
    const cards = proposal
      ? h('div', { className: 'gwp-stu-open-cands' }, proposal.candidates.map((candidate) => {
        const selected = candidate.id === chosenId
        const pending = busy === `stack-${candidate.id}`
        return h('article', { key: candidate.id, className: `gwp-stu-open-cand${candidate.recommended ? ' is-rec' : ''}` },
          h('div', { className: 'gwp-stu-open-cand-top' },
            h('span', { className: 'gwp-stu-open-cand-name' }, candidate.label),
            candidate.recommended ? h('span', { className: 'gwp-stu-open-rec' }, h(Icon, { name: 'sparkles', size: 8 }), t('studio.openRecommend')) : null),
          h('p', { className: 'gwp-stu-open-reason' }, candidate.reason),
          candidate.components.length > 0
            ? h('div', { className: 'gwp-stu-open-meta' },
              h('b', null, t('studio.openComponents')),
              h('span', { className: 'gwp-stu-open-comp' }, candidate.components.map((item, index) => h('span', { key: index }, item))))
            : null,
          h('p', { className: 'gwp-stu-open-tradeoff' }, h('b', null, `${t('studio.openTradeoff')}：`), candidate.tradeoff),
          h('button', {
            type: 'button',
            className: `gwp-actionbtn ${candidate.recommended && !chosenId ? 'is-primary' : 'is-secondary'} gwp-stu-open-btn`,
            disabled: Boolean(busy) || !canChooseStack || selected,
            onClick: () => { void chooseStack(candidate) },
          }, pending
            ? h(React.Fragment, null, h('span', { className: 'gwp-btn-spinner', 'aria-hidden': true }), t('studio.openChoosing'))
            : selected
              ? t('studio.openSelected')
              : chosenId ? t('studio.openReselect') : t('studio.openChoose')))
      }))
      : null
    discoveryBlock = h('section', { className: 'gwp-stu-open', 'aria-label': t('studio.openTitle') },
      h('div', { className: 'gwp-stu-open-head' },
        h('span', { className: 'gwp-stu-kicker' }, h(Icon, { name: 'message', size: 12 }), t('studio.openTitle')),
        h('span', { className: 'gwp-stu-open-progress' }, tf(t, 'studio.openProgress', { done: String(doneCount) }))),
      h('p', { className: 'gwp-stu-open-note' }, t('studio.openNote')),
      answered.some((item) => Boolean(item.value))
        ? h('div', { className: 'gwp-stu-open-answers' }, answered.filter((item) => Boolean(item.value)).map((item) =>
          h('span', { key: item.key, className: 'gwp-stu-open-answer' },
            h('b', null, t(`studio.open${item.key === 'referenceGames' ? 'Games' : item.key === 'dimension' ? 'Dimension' : item.key === 'visualStyle' ? 'Style' : item.key === 'platform' ? 'Platform' : 'Tech'}`)),
            h('span', null, item.value))))
        : null,
      !discovery.completedAt
        ? h('div', { className: 'gwp-stu-open-question' },
          h('span', null, t('studio.openQuestion')),
          h('p', null, nextKey ? t(`studio.openQ.${nextKey}`) : ''))
        : !proposal
          ? h('p', { className: 'gwp-stu-open-wait' }, t('studio.openWaiting'))
          : chosenCandidate
            ? h(React.Fragment, null,
              h('div', { className: 'gwp-stu-open-chosen' },
                h(Icon, { name: 'check', size: 13 }),
                h('div', null,
                  h('strong', null, `${t('studio.openChosen')}：${chosenCandidate.label}`),
                  h('span', null, t('studio.openChosenNext')))),
              cards ? h('details', { className: 'gwp-stu-open-fold' },
                h('summary', null, t('studio.openCandidatesFold')),
                cards) : null)
            : h(React.Fragment, null,
              h('div', { className: 'gwp-stu-open-cand-top' },
                h('span', { className: 'gwp-stu-kicker' }, h(Icon, { name: 'target', size: 12 }), t('studio.openProposalTitle'))),
              proposal?.rationale ? h('p', { className: 'gwp-stu-open-note' }, proposal.rationale) : null,
              cards,
              h('p', { className: 'gwp-stu-open-foot' }, t('studio.openNotSupported'))),
      openNotice
        ? h('div', { className: `gwp-notice is-${openNotice.kind}`, role: openNotice.kind === 'error' ? 'alert' : 'status' }, openNotice.text)
        : null)
  }

  // ---- Slice queue block -------------------------------------------------
  const sliceRows = slices.map((slice) => {
    const isActive = active?.id === slice.id
    const status = slice.status
    const statusIcon = status === 'accepted' ? 'check' : status === 'review' ? 'play' : status === 'rework' ? 'rotate' : status === 'working' ? 'clock' : 'clock'
    const statusPill = h('span', { className: `gwp-stu-status is-${status}` },
      h(Icon, { name: statusIcon, size: 9 }), sliceStatusLabel(t, status))
    const round = slice.rounds > 0
      ? h('span', { className: 'gwp-stu-round' }, tf(t, 'studio.sliceRound', { round: String(slice.rounds + 1) }))
      : null
    const verified = verifiedState(slice)
    const vtag = verified
      ? h('span', { className: `gwp-stu-vtag is-${verified}` },
        h(Icon, { name: verified === 'verified' ? 'check' : 'clock', size: 9 }),
        t(verified === 'verified' ? 'studio.sliceVerified' : 'studio.sliceUnverified'))
      : null
    const note = slice.note && String(slice.note).trim()
      ? h('div', { className: 'gwp-stu-note' },
        h('strong', null, t('studio.sliceNote')),
        h('span', null, slice.note))
      : null
    if (isActive) {
      const verifyCount = Array.isArray(slice.verify) ? slice.verify.filter((item) => Boolean(item && String(item).trim())).length : 0
      const hasMore = verifyCount > 0 || Boolean(slice.userStory) || Boolean(slice.change)
      const moreSummary = verifyCount > 0
        ? tf(t, 'studio.sliceMore', { count: String(verifyCount) })
        : t('studio.sliceMorePlain')
      return h('article', { key: slice.id, className: `gwp-stu-slice is-active is-${status}`, 'aria-label': `${slice.id} ${slice.title}` },
        h('div', { className: 'gwp-stu-slice-head' },
          h('span', { className: 'gwp-stu-slice-kicker' }, t('studio.sliceNow')),
          h('span', { className: 'gwp-stu-slice-id' }, slice.id),
          statusPill),
        h('strong', { className: 'gwp-stu-slice-title' }, slice.title),
        (round || vtag)
          ? h('div', { className: 'gwp-stu-slice-meta' }, round, vtag)
          : null,
        h('p', { className: 'gwp-stu-playable' }, slice.playable || '—'),
        note,
        h(SliceFacts, { slice, t }),
        h(ModulesRow, { modules: slice.modules || [], t }),
        hasMore
          ? h('details', { className: 'gwp-stu-more' },
            h('summary', null, h(Icon, { name: 'chevronRight', size: 11, className: 'gwp-stu-more-chev' }), moreSummary),
            slice.userStory
              ? h('div', { className: 'gwp-stu-more-row' },
                h('span', { className: 'gwp-stu-factlabel' }, t('studio.sliceUserStory')),
                h('p', null, slice.userStory))
              : null,
            h(VerifyList, { slice, t }),
            slice.change
              ? h('div', { className: 'gwp-stu-more-row' },
                h('span', { className: 'gwp-stu-factlabel' }, t('studio.sliceChange')),
                h('p', null, slice.change))
              : null)
          : null,
        showDecision
          ? h('div', { className: 'gwp-stu-decision' },
            h('div', { className: 'gwp-stu-decision-head' }, h(Icon, { name: 'target', size: 11 }), t('studio.decisionTitle')),
            h('p', { className: 'gwp-stu-decision-note' }, t('studio.decisionNote')),
            h('div', { className: 'gwp-stu-decision-row' },
              h('button', {
                type: 'button', className: 'gwp-actionbtn is-primary gwp-stu-decision-btn',
                disabled: Boolean(busy), onClick: () => { void decideSlice('accept') },
              }, busy === 'accept'
                ? h(React.Fragment, null, h('span', { className: 'gwp-btn-spinner', 'aria-hidden': true }), t('studio.acceptBusy'))
                : t('studio.accept')),
              h('button', {
                type: 'button', className: 'gwp-actionbtn is-secondary gwp-stu-decision-btn',
                disabled: Boolean(busy), onClick: () => { void decideSlice('rework') },
              }, busy === 'rework'
                ? h(React.Fragment, null, h('span', { className: 'gwp-btn-spinner', 'aria-hidden': true }), t('studio.reworkBusy'))
                : t('studio.rework'))))
          : null)
    }
    return h('details', { key: slice.id, className: `gwp-stu-slice is-row is-${status}` },
      h('summary', { className: 'gwp-stu-row-summary' },
        h('span', { className: 'gwp-stu-slice-id' }, slice.id),
        h('span', { className: 'gwp-stu-row-title', title: slice.title }, slice.title),
        round,
        statusPill,
        h(Icon, { name: 'chevronDown', size: 12, className: 'gwp-stu-row-chev' })),
      h('div', { className: 'gwp-stu-row-body' },
        h('p', { className: 'gwp-stu-playable is-small' }, slice.playable || '—'),
        note,
        h(SliceFacts, { slice, t }),
        h(ModulesRow, { modules: slice.modules || [], t }),
        vtag,
        slice.userStory
          ? h('div', { className: 'gwp-stu-more-row' },
            h('span', { className: 'gwp-stu-factlabel' }, t('studio.sliceUserStory')),
            h('p', null, slice.userStory))
          : null,
        h(VerifyList, { slice, t }),
        slice.change
          ? h('div', { className: 'gwp-stu-more-row' },
            h('span', { className: 'gwp-stu-factlabel' }, t('studio.sliceChange')),
            h('p', null, slice.change))
          : null))
  })

  const emptySlicesText = stageId === 'G1'
    ? t('studio.slicesEmptyG1')
    : stageId === 'G2'
      ? t('studio.slicesEmptyG2')
      : t('studio.slicesEmptyLater')
  const slicesState = total > 0
    ? { tone: (accepted === total ? 'ok' : 'neutral') as StatusTone, icon: accepted === total ? 'check' : 'list', text: tf(t, 'studio.slicesProgress', { accepted: String(accepted), total: String(total) }) }
    : { tone: 'neutral' as StatusTone, icon: 'list', text: t('studio.slicesEmptyPill') }
  const slicesBlock = h('div', { className: 'gwp-stu-block' },
    h('div', { className: 'gwp-stu-blockhead' },
      h('h4', { className: 'gwp-stu-kicker' }, h(Icon, { name: 'list', size: 12 }), t('studio.slicesTitle')),
      h('span', { className: `gwp-stu-state is-${slicesState.tone}` },
        h(Icon, { name: slicesState.icon, size: 10 }),
        h('span', { className: 'gwp-stu-state-text' }, slicesState.text))),
    // Rendered at block level (not inside the active card): a decision replaces the active
    // slice and may clear it entirely, and the follow-up notice must survive that update.
    decisionNotice
      ? h('div', { className: `gwp-notice is-${decisionNotice.kind} gwp-stu-slice-notice`, role: decisionNotice.kind === 'error' ? 'alert' : 'status' }, decisionNotice.text)
      : null,
    total > 0
      ? h('div', {
        className: 'gwp-stu-bar', role: 'progressbar',
        'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': accepted,
        'aria-label': tf(t, 'studio.slicesProgress', { accepted: String(accepted), total: String(total) }),
      }, h('span', { className: 'gwp-stu-bar-fill', style: { width: `${pct}%` } }))
      : null,
    total > 0
      ? h('div', { className: 'gwp-stu-slices' }, sliceRows)
      : h(EmptyHint, { icon: 'list', text: emptySlicesText }))

  // ---- Git / safety block ------------------------------------------------
  let compare: { tone: StatusTone; icon: string; text: string } | null = null
  if (gitAvailable && git) {
    if (!baseline || !headShort) {
      compare = { tone: 'neutral', icon: 'clock', text: t('studio.gitBaseUnknown') }
    } else if (sameCommit(baseline, git.head)) {
      compare = {
        tone: studio.activeSliceBase ? 'warn' : 'neutral',
        icon: 'clock',
        text: t(studio.activeSliceBase ? 'studio.gitBaseSame' : 'studio.gitBaselineSame'),
      }
    } else {
      compare = {
        tone: 'ok', icon: 'check',
        text: t(studio.activeSliceBase ? 'studio.gitBaseAhead' : 'studio.gitBaselineAhead'),
      }
    }
  }
  const gitBlock = h('div', { className: 'gwp-stu-git' },
    h('div', { className: 'gwp-stu-git-head' },
      h('span', { className: 'gwp-stu-git-ico' }, h(Icon, { name: 'rotate', size: 12 })),
      h('span', { className: 'gwp-stu-kicker' }, t('studio.gitTitle')),
      gitAvailable && git
        ? h('span', {
          className: `gwp-stu-git-pill is-${git.clean ? 'ok' : 'warn'}`,
          title: changedCount > 0 ? changed.join('\n') : undefined,
        },
          h(Icon, { name: git.clean ? 'check' : 'edit', size: 9 }),
          git.clean
            ? t('studio.gitClean')
            : changedCount > 0
              ? tf(t, 'studio.gitDirty', { count: String(changedCount) })
              : t('studio.gitDirtyUnknown'))
        : h('span', { className: 'gwp-stu-git-pill is-neutral' },
          h(Icon, { name: 'alert', size: 9 }), t('studio.gitUnavailable'))),
    gitAvailable && git
      ? h(React.Fragment, null,
        h('div', { className: 'gwp-stu-git-line' },
          h('code', { className: 'gwp-stu-branch', title: git.branch || '' }, git.branch || '—'),
          headShort ? h('code', { className: 'gwp-stu-hash', title: git.head || '' }, headShort) : null,
          git.lastCommit
            ? h('span', { className: 'gwp-stu-commit', title: git.lastCommit }, git.lastCommit)
            : (headShort ? null : h('span', { className: 'gwp-stu-muted' }, t('studio.gitNoCommit')))),
        compare
          ? h('div', { className: 'gwp-stu-git-base' },
            h('span', { className: `gwp-stu-git-pill is-${compare.tone}` },
              h(Icon, { name: compare.icon, size: 9 }), compare.text),
            baselineShort && headShort
              ? h('span', { className: 'gwp-stu-git-range' }, `${baselineShort} → ${headShort}`)
              : null)
          : null)
      : h('p', { className: 'gwp-stu-hint' }, h(Icon, { name: 'alert', size: 11 }), t('studio.gitUnavailableHint')),
    stageId === 'G7'
      ? h('p', { className: 'gwp-stu-git-note' }, h(Icon, { name: 'lock', size: 10 }), t('studio.gitReleaseNote'))
      : null)

  return h('section', { className: 'gwp-card gwp-studio', 'aria-label': t('studio.boardTitle') },
    h('div', { className: 'gwp-section-head' },
      h('div', { className: 'gwp-section-titlewrap' },
        h('span', { className: 'gwp-icon-tile is-violet' }, h(Icon, { name: 'gamepad', size: 16 })),
        h('span', { className: 'gwp-section-copy' },
          h('h3', { className: 'gwp-section-title' }, t('studio.boardTitle')),
          h('span', { className: 'gwp-section-sub' }, t('studio.boardSub')))),
      h('span', { className: `gwp-stu-badge is-${project.completed ? 'ok' : g2Passed ? 'ok' : 'wait'}` },
        h(Icon, { name: project.completed ? 'check' : g2Passed ? 'lock' : 'sparkles', size: 10 }),
        project.completed ? t('studio.blueprintDone') : g2Passed ? t('studio.blueprintLocked') : t('studio.blueprintDraft'))),
    discoveryBlock,
    showStyleBlock ? styleBlock : null,
    showStackBlock ? stackBlock : null,
    showSlicesBlock ? slicesBlock : null,
    gitBlock)
}
