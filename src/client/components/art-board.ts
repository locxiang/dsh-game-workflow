/**
 * Art workshop (美术工坊): requirement-driven art assets, user-owned art
 * decisions, real output previews and read-only tool connection states.
 *
 * - Open decisions never auto-pick the recommended option: the user clicks an
 *   option, may add a note, then confirms. `decideArt` is sent only then.
 * - Review assets show their real previews (via the owner-only asset GET
 *   route) and accept / rework controls; rework requires a note.
 * - Previews only load for project-relative art files; any other `preview`
 *   value is shown as plain text. Image errors become a graceful placeholder.
 * - Providers are read-only status; "可用" is shown only when state === 'ready'.
 */

import { React, h, useState } from '../runtime'
import { request } from '../api'
import { formatDate, tf } from '../helpers'
import { Icon } from './icons'
import { ReviewControls } from './review-controls'
import type {
  ArtAsset, ArtAssetKind, ArtAssetStatus, ArtDecision, ArtPipeline,
  ArtProviderView, ArtView, ProjectView, RequirementItem,
} from '../../shared/contract'

type Translate = (key: string, vars?: Record<string, string>) => string
type Notice = { kind: 'success' | 'error'; text: string }
type Tone = 'ok' | 'wait' | 'ai' | 'warn' | 'neutral'

const ART_STATUS: Record<ArtAssetStatus, { key: string; tone: Tone }> = {
  planned: { key: 'art.status.planned', tone: 'neutral' },
  ready: { key: 'art.status.ready', tone: 'neutral' },
  producing: { key: 'art.status.producing', tone: 'ai' },
  needs_decision: { key: 'art.status.needs_decision', tone: 'wait' },
  review: { key: 'art.status.review', tone: 'wait' },
  accepted: { key: 'art.status.accepted', tone: 'ok' },
  rework: { key: 'art.status.rework', tone: 'warn' },
}
const STATUS_ORDER: Record<string, number> = {
  review: 0, needs_decision: 1, rework: 2, producing: 3, ready: 4, planned: 5, accepted: 6,
}

const PROVIDER_STATE: Record<string, { key: string; tone: Tone }> = {
  ready: { key: 'art.provider.ready', tone: 'ok' },
  needs_auth: { key: 'art.provider.needs_auth', tone: 'warn' },
  not_configured: { key: 'art.provider.not_configured', tone: 'neutral' },
  not_running: { key: 'art.provider.not_running', tone: 'warn' },
  not_installed: { key: 'art.provider.not_installed', tone: 'neutral' },
  connecting: { key: 'art.provider.connecting', tone: 'ai' },
  unavailable: { key: 'art.provider.unavailable', tone: 'warn' },
  unknown: { key: 'art.provider.unknown', tone: 'neutral' },
}

/** Scoped styles. Appended inside .gwp-root when the art board is rendered. */
export const ART_CSS = `
.gwp-art { position: relative; overflow: hidden; }
.gwp-art::before { content: ''; position: absolute; inset: 0 0 auto; height: 3px; background: linear-gradient(90deg, #df6687, #a074ff 48%, #2795f5); opacity: .8; }
.gwp-art-pills { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 5px; flex: none; }
.gwp-art-pill { display: inline-flex; align-items: center; gap: 3px; padding: 2px 7px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 700; line-height: 1.45; white-space: nowrap; }
.gwp-art-pill.is-wait { color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-violet) 32%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base)); }
.gwp-art-pill.is-review { color: color-mix(in srgb, var(--gwp-cyan) 82%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-cyan) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 9%, var(--dsw-alias-bg-base)); }
.gwp-art > .gwp-notice { margin: 0 0 9px; font-size: 11px; line-height: 1.58; }
.gwp-art-empty { display: flex; align-items: flex-start; gap: 7px; padding: 10px 11px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 90%, transparent); border-radius: 11px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; }
.gwp-art-empty > svg { flex: none; margin-top: 2px; color: color-mix(in srgb, var(--gwp-rose) 74%, var(--dsw-alias-label-secondary)); }
.gwp-art-subhead { display: flex; align-items: center; gap: 5px; margin: 11px 0 7px; color: var(--dsw-alias-label-primary); font-size: 10.5px; font-weight: 760; letter-spacing: .02em; line-height: 1.4; }
.gwp-art-subhead:first-child { margin-top: 2px; }
.gwp-art-subhead > svg { flex: none; color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); }
.gwp-art-count { display: inline-flex; align-items: center; padding: 0 5px; border-radius: 99px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-weight: 720; line-height: 1.6; }

/* real previews */
.gwp-art-media { position: relative; display: inline-flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 84%, transparent); background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-rose) 10%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base))); color: var(--dsw-alias-label-secondary); vertical-align: top; }
.gwp-art-media.is-thumb { flex: none; width: 54px; height: 54px; }
.gwp-art-media.is-shot { display: flex; width: 100%; aspect-ratio: 16 / 10; }
.gwp-art-media.is-fallback { flex-direction: column; gap: 3px; padding: 4px; box-sizing: border-box; text-align: center; background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-rose) 9%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-violet) 8%, var(--dsw-alias-bg-base))); }
.gwp-art-img { display: block; width: 100%; height: 100%; object-fit: cover; }
.gwp-art-fallback-text { display: -webkit-box; max-width: 100%; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 8.5px; line-height: 1.4; overflow-wrap: anywhere; }
.gwp-art-shots { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 7px; margin-top: 8px; min-width: 0; }
.gwp-art-shot { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.gwp-art-shotcap { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.45; }

/* decisions */
.gwp-art-open { min-width: 0; }
.gwp-art-decision { min-width: 0; padding: 10px 10px 11px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 32%, var(--dsw-alias-border-l1)); background: linear-gradient(155deg, color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--dsw-alias-bg-base) 92%, transparent) 55%, color-mix(in srgb, var(--gwp-cyan) 6%, var(--dsw-alias-bg-base))); box-shadow: 0 12px 26px -24px rgba(66, 52, 180, .55); }
.gwp-art-decision + .gwp-art-decision { margin-top: 8px; }
.gwp-art-decision-top { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 7px; min-width: 0; }
.gwp-art-id { flex: none; padding: 1px 5px; border-radius: 5px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9px; font-weight: 650; line-height: 1.5; letter-spacing: .01em; white-space: nowrap; }
.gwp-art-decision-title { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 760; line-height: 1.42; overflow-wrap: anywhere; }
.gwp-art-question { margin: 5px 0 0; color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-art-reqs { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-top: 6px; min-width: 0; }
.gwp-art-req { display: inline-flex; align-items: center; gap: 3px; max-width: 100%; padding: 1.5px 6px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--gwp-cyan) 24%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 6%, transparent); color: var(--dsw-alias-label-primary); font-size: 9px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
.gwp-art-req > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.gwp-art-req.is-more { color: var(--dsw-alias-label-secondary); font-weight: 700; }
.gwp-art-options { display: flex; flex-direction: column; gap: 6px; margin-top: 9px; min-width: 0; }
.gwp-art-option { display: flex; align-items: flex-start; gap: 7px; width: 100%; min-width: 0; padding: 8px 9px; border-radius: 11px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 88%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 84%, transparent); color: var(--dsw-alias-label-primary); text-align: left; cursor: pointer; font: inherit; transition: border-color .16s ease, background .16s ease, box-shadow .16s ease, transform .16s ease; box-sizing: border-box; }
.gwp-art-option:hover:not(:disabled) { border-color: color-mix(in srgb, var(--gwp-violet) 48%, var(--dsw-alias-border-l1)); }
.gwp-root .gwp-art-option:disabled { opacity: .68; cursor: wait; }
.gwp-art-option:focus-visible { outline: 2px solid var(--gwp-violet); outline-offset: 2px; }
.gwp-art-option.is-selected { border-color: var(--gwp-violet); background: color-mix(in srgb, var(--gwp-violet) 8%, var(--dsw-alias-bg-base)); box-shadow: 0 0 0 2px color-mix(in srgb, var(--gwp-violet) 22%, transparent); }
.gwp-art-optdot { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; margin-top: 1px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent); background: var(--dsw-alias-bg-base); color: #fff; }
.gwp-art-option.is-selected .gwp-art-optdot { border-color: transparent; background: linear-gradient(135deg, #6c5ce7, #2795f5); }
.gwp-art-optmain { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.gwp-art-opt-top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.gwp-art-opt-label { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 700; line-height: 1.45; overflow-wrap: anywhere; }
.gwp-art-recommend { display: inline-flex; align-items: center; gap: 3px; flex: none; padding: 1px 6px; border-radius: 99px; color: color-mix(in srgb, var(--gwp-mint) 78%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-mint) 10%, transparent); font-size: 8.5px; font-weight: 720; line-height: 1.45; white-space: nowrap; }
.gwp-art-recommend > svg { flex: none; }
.gwp-art-opt-sum { color: var(--dsw-alias-label-primary); font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-opt-trade { color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-opt-trade > em { margin-right: 4px; padding: 0 4px; border-radius: 4px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-style: normal; font-size: 8.5px; font-weight: 700; line-height: 1.6; }
.gwp-art-optmain > .gwp-art-media.is-shot { max-width: 160px; margin-top: 5px; }
.gwp-art-previewtext { display: -webkit-box; max-width: 100%; margin-top: 4px; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; padding: 3px 6px; border-radius: 6px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 84%, transparent); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 8.5px; line-height: 1.5; overflow-wrap: anywhere; }
.gwp-art-decide { margin-top: 9px; min-width: 0; }
.gwp-art-notelabel { display: grid; gap: 4px; margin: 0; color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 600; }
.gwp-art-note { min-height: 48px; padding: 6px 8px; resize: vertical; font-size: 11px; }
.gwp-art-picked { display: flex; align-items: flex-start; gap: 4px; margin: 6px 0 0; color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); font-size: 10px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.gwp-art-picked > svg { flex: none; margin-top: 2px; }
.gwp-art-picked.is-empty { color: var(--dsw-alias-label-secondary); font-weight: 500; }
.gwp-art-pickerror { margin: 6px 0 0; padding: 6px 8px; font-size: 10.5px; line-height: 1.55; }
.gwp-art-confirmrow { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; margin-top: 8px; min-width: 0; }
.gwp-root .gwp-art-confirmrow .gwp-actionbtn { flex: 1 1 124px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; min-height: 34px; padding: 7px 10px; font-size: 11.5px; font-weight: 660; line-height: 1.35; }
.gwp-art-decide-hint { flex: 2 1 132px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.5; overflow-wrap: anywhere; }

/* assets */
.gwp-art-assets { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.gwp-art-asset { min-width: 0; padding: 9px 10px 10px; border-radius: 13px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent); }
.gwp-art-asset.is-review { border-color: color-mix(in srgb, var(--gwp-cyan) 36%, var(--dsw-alias-border-l1)); background: linear-gradient(155deg, color-mix(in srgb, var(--gwp-cyan) 7%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--dsw-alias-bg-base) 92%, transparent)); border-radius: 15px; box-shadow: 0 12px 24px -24px rgba(18, 96, 140, .5); }
.gwp-art-asset.is-rework { border-color: color-mix(in srgb, var(--gwp-gold) 40%, var(--dsw-alias-border-l1)); }
.gwp-art-asset.is-accepted { background: color-mix(in srgb, var(--gwp-mint) 4%, var(--dsw-alias-bg-base)); }
.gwp-art-asset-main { display: grid; grid-template-columns: 54px minmax(0, 1fr); align-items: flex-start; gap: 9px; min-width: 0; }
.gwp-art-asset-info { min-width: 0; }
.gwp-art-asset-top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.gwp-art-stage { display: inline-flex; align-items: center; gap: 3px; flex: none; padding: 1.5px 6px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent); color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-weight: 720; line-height: 1.45; white-space: nowrap; }
.gwp-art-stage.is-ok { color: color-mix(in srgb, var(--gwp-mint) 76%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-mint) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 9%, var(--dsw-alias-bg-base)); }
.gwp-art-stage.is-wait { color: color-mix(in srgb, var(--gwp-cyan) 82%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-cyan) 36%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 9%, var(--dsw-alias-bg-base)); }
.gwp-art-stage.is-ai { color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-violet) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base)); }
.gwp-art-stage.is-warn { color: color-mix(in srgb, var(--gwp-gold) 74%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-gold) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 9%, var(--dsw-alias-bg-base)); }
.gwp-art-kind { flex: none; color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 600; line-height: 1.5; white-space: nowrap; }
.gwp-art-title { margin: 3px 0 0; color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 740; line-height: 1.42; letter-spacing: -.005em; overflow-wrap: anywhere; }
.gwp-art-purpose { display: -webkit-box; margin: 4px 0 0; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.54; overflow-wrap: anywhere; }
.gwp-art-asset.is-review .gwp-art-purpose, .gwp-art-asset.is-rework .gwp-art-purpose { -webkit-line-clamp: 3; }
.gwp-art-note { display: flex; align-items: flex-start; gap: 6px; margin: 7px 0 0; padding: 6px 8px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--gwp-gold) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 7%, var(--dsw-alias-bg-base)); font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-note > strong { flex: none; color: color-mix(in srgb, var(--gwp-gold) 70%, var(--dsw-alias-label-primary)); font-size: 9.5px; font-weight: 760; line-height: 1.7; white-space: nowrap; }
.gwp-art-note > span { min-width: 0; color: var(--dsw-alias-label-primary); }
.gwp-art-acceptance { margin: 7px 0 0; padding: 6px 8px; border-radius: 9px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 88%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-acceptance > span { display: block; margin-bottom: 1px; color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 700; letter-spacing: .02em; }
.gwp-art-acceptance > p { margin: 0; color: var(--dsw-alias-label-primary); }
.gwp-art-nopreview { margin: 7px 0 0; padding: 7px 8px; border-radius: 9px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 88%, transparent); color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-hint { display: flex; align-items: flex-start; gap: 5px; margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-hint > svg { flex: none; margin-top: 2px; color: color-mix(in srgb, var(--gwp-cyan) 80%, var(--dsw-alias-label-primary)); }
.gwp-art-acceptedline { display: flex; align-items: center; gap: 4px; margin: 6px 0 0; color: color-mix(in srgb, var(--gwp-mint) 76%, var(--dsw-alias-label-primary)); font-size: 9.5px; font-weight: 650; line-height: 1.5; }
.gwp-art-acceptedline > svg { flex: none; }
.gwp-art-review { margin-top: 8px; padding-top: 8px; border-top: 1px dashed color-mix(in srgb, var(--gwp-cyan) 28%, var(--dsw-alias-border-l1)); min-width: 0; }
.gwp-art-more { margin-top: 7px; min-width: 0; }
.gwp-art-more > summary { display: inline-flex; align-items: center; gap: 4px; width: fit-content; max-width: 100%; list-style: none; cursor: pointer; color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 650; line-height: 1.5; }
.gwp-art-more > summary::-webkit-details-marker { display: none; }
.gwp-art-more > summary:hover { color: var(--dsw-alias-label-primary); }
.gwp-art-more > summary:focus-visible { outline: 2px solid var(--gwp-violet); outline-offset: 2px; border-radius: 5px; }
.gwp-art-chev { flex: none; transition: transform .18s ease; }
.gwp-art-more[open] > summary .gwp-art-chev, .gwp-art-fold[open] > summary .gwp-art-chev { transform: rotate(90deg); }
.gwp-art-morebody, .gwp-art-foldbody { margin-top: 6px; padding-top: 6px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); min-width: 0; }
.gwp-art-asset > .gwp-art-more:first-of-type { margin-top: 8px; }
.gwp-art-fact { display: flex; align-items: flex-start; gap: 6px; min-width: 0; }
.gwp-art-fact + .gwp-art-fact { margin-top: 5px; }
.gwp-art-factlabel { flex: none; width: 58px; padding-top: 1px; color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 650; line-height: 1.55; }
.gwp-art-facttext { flex: 1; min-width: 0; margin: 0; color: var(--dsw-alias-label-primary); font-size: 10px; line-height: 1.58; overflow-wrap: anywhere; white-space: pre-wrap; }
.gwp-art-out { display: flex; flex-direction: column; gap: 5px; margin-top: 5px; min-width: 0; }
.gwp-art-outrow { display: flex; flex-direction: column; gap: 1px; min-width: 0; padding: 5px 7px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 58%, transparent); }
.gwp-art-outtop { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.gwp-art-outlabel { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 10px; font-weight: 650; line-height: 1.45; overflow-wrap: anywhere; }
.gwp-art-tag { flex: none; padding: 0 5px; border-radius: 5px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 8px; font-weight: 650; line-height: 1.55; white-space: nowrap; }
.gwp-art-outnote { color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.5; overflow-wrap: anywhere; }
.gwp-art-outpath { color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 8.5px; line-height: 1.5; overflow-wrap: anywhere; word-break: break-all; }

/* decided / accepted folds */
.gwp-art-fold { margin-top: 9px; padding: 8px 9px; border-radius: 11px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 52%, transparent); min-width: 0; }
.gwp-art-fold > summary { display: flex; align-items: center; gap: 5px; min-width: 0; list-style: none; cursor: pointer; color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 650; line-height: 1.5; }
.gwp-art-fold > summary::-webkit-details-marker { display: none; }
.gwp-art-fold > summary:hover { color: var(--dsw-alias-label-primary); }
.gwp-art-fold > summary:focus-visible { outline: 2px solid var(--gwp-violet); outline-offset: 2px; border-radius: 5px; }
.gwp-art-fold-summarytext { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwp-art-decided { min-width: 0; }
.gwp-art-decided + .gwp-art-decided { margin-top: 7px; padding-top: 7px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); }
.gwp-art-decided-top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.gwp-art-decided-title { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 10.5px; font-weight: 700; line-height: 1.45; overflow-wrap: anywhere; }
.gwp-art-decided-choice { display: flex; align-items: flex-start; gap: 5px; margin: 4px 0 0; color: var(--dsw-alias-label-primary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-fieldlabel { flex: none; color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 650; line-height: 1.7; }
.gwp-art-decided-sum, .gwp-art-decided-note { display: flex; align-items: flex-start; gap: 5px; margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-decided-date { display: block; margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.5; opacity: .85; }

/* providers: read-only, quiet */
.gwp-art-providers { margin-top: 11px; padding-top: 9px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); min-width: 0; }
.gwp-art-provider { min-width: 0; padding: 6px 8px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 50%, transparent); }
.gwp-art-provider + .gwp-art-provider { margin-top: 5px; }
.gwp-art-provider-top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.gwp-art-provider-label { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 10.5px; font-weight: 680; line-height: 1.45; overflow-wrap: anywhere; }
.gwp-art-provider-state { display: inline-flex; align-items: center; gap: 3px; flex: none; margin-left: auto; padding: 1.5px 6px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 78%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent); color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-weight: 720; line-height: 1.45; white-space: nowrap; }
.gwp-art-provider-state.is-ok { color: color-mix(in srgb, var(--gwp-mint) 76%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-mint) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 9%, var(--dsw-alias-bg-base)); }
.gwp-art-provider-state.is-warn { color: color-mix(in srgb, var(--gwp-gold) 72%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-gold) 38%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 8%, var(--dsw-alias-bg-base)); }
.gwp-art-provider-state.is-ai { color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-violet) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base)); }
.gwp-art-provider-detail { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-art-providers .gwp-art-more { margin-top: 2px; }
.gwp-art-providers .gwp-art-morebody { padding-top: 4px; }
.gwp-art-provider-note { display: flex; align-items: flex-start; gap: 4px; margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.55; overflow-wrap: anywhere; opacity: .92; }
.gwp-art-provider-note > svg { flex: none; margin-top: 2px; }
@media (max-width: 380px) {
  .gwp-art-decision { padding: 9px 8px 10px; }
  .gwp-art-asset { padding: 8px 8px 9px; }
  .gwp-art-asset-main { grid-template-columns: 46px minmax(0, 1fr); gap: 7px; }
  .gwp-art-media.is-thumb { width: 46px; height: 46px; }
  .gwp-art-factlabel { width: 48px; }
}
@media (prefers-reduced-motion: reduce) {
  .gwp-art-option { transition: none; transform: none; }
  .gwp-art-chev { transition: none; }
}
`

const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

function isSafeRelative(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const file = value.trim()
  if (!file || file.length > 320) return false
  if (SCHEME_RE.test(file) || file.startsWith('//') || file.startsWith('/') || file.startsWith('\\')) return false
  const segments = file.split(/[\\/]+/)
  return !segments.includes('..')
}

function artFileUrl(projectPath: string, file: string): string {
  return `/api/game-workflow?asset=art&path=${encodeURIComponent(projectPath)}&file=${encodeURIComponent(file)}`
}

/** Project-relative output path → owner-only asset GET URL, or null when unsafe/absent. */
function outputSrc(projectPath: string, path: unknown): string | null {
  return isSafeRelative(path) ? artFileUrl(projectPath, path.trim()) : null
}

/** Decision preview: only local art-folder files become images; anything else stays plain text. */
function previewOf(projectPath: string, preview: unknown): { src: string | null; text: string } {
  if (typeof preview !== 'string') return { src: null, text: '' }
  const raw = preview.trim()
  if (!raw) return { src: null, text: '' }
  if (isSafeRelative(raw) && raw.startsWith('.dsh-game-workflow/art/')) {
    return { src: artFileUrl(projectPath, raw), text: '' }
  }
  return { src: null, text: raw }
}

function shortMoment(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const KIND_KEYS: Record<ArtAssetKind, string> = {
  character: 'art.kind.character', environment: 'art.kind.environment', prop: 'art.kind.prop',
  icon: 'art.kind.icon', ui: 'art.kind.ui', vfx: 'art.kind.vfx', other: 'art.kind.other',
}
const PIPELINE_KEYS: Record<ArtPipeline, string> = {
  meshy_image: 'art.pipeline.meshy_image', meshy_3d: 'art.pipeline.meshy_3d',
  blender_refine: 'art.pipeline.blender_refine', manual: 'art.pipeline.manual',
}

function copy(t: Translate, key: string, fallback: string): string {
  const value = t(key)
  return value && value !== key ? value : fallback
}

function ArtThumb({ src, label, t, size }: {
  src: string | null
  label: string
  t: Translate
  size: 'thumb' | 'shot'
}) {
  const [failed, setFailed] = useState(false)
  const hadSrc = Boolean(src)
  if (hadSrc && !failed) {
    return h('span', { className: `gwp-art-media is-${size}`, title: label },
      h('img', {
        className: 'gwp-art-img',
        src: src as string,
        alt: label,
        loading: 'lazy',
        onError: () => setFailed(true),
      }))
  }
  return h('span', {
    className: `gwp-art-media is-${size} is-fallback`,
    title: label,
    role: 'img',
    'aria-label': `${label}：${hadSrc ? t('art.previewFailed') : t('art.noPreview')}`,
  },
    h(Icon, { name: 'image', size: size === 'shot' ? 18 : 14 }),
    h('span', { className: 'gwp-art-fallback-text' }, hadSrc ? t('art.previewFailed') : t('art.noPreview')))
}

function reqChips(ids: string[] | undefined, reqMap: Map<string, RequirementItem>, max = 3) {
  if (!ids || ids.length === 0) return null
  const shown = ids.slice(0, max)
  const rest = ids.slice(max)
  return h('div', { className: 'gwp-art-reqs' },
    shown.map((id) => {
      const item = reqMap.get(id)
      const text = item ? `${item.id} · ${item.title}` : id
      return h('span', { key: id, className: 'gwp-art-req', title: text }, h(Icon, { name: 'target', size: 9 }), h('span', null, text))
    }),
    rest.length > 0
      ? h('span', { className: 'gwp-art-req is-more', title: rest.join('、') }, `+${rest.length}`)
      : null)
}

interface OutputEntry {
  index: number
  src: string | null
  output: ArtAsset['outputs'][number]
}

function OutputRows({ entries, t }: { entries: OutputEntry[]; t: Translate }) {
  return h('div', { className: 'gwp-art-out' },
    entries.map(({ output, index }) => h('div', { key: index, className: 'gwp-art-outrow' },
      h('div', { className: 'gwp-art-outtop' },
        h('span', { className: 'gwp-art-outlabel' }, output.label || `#${index + 1}`),
        output.tool ? h('span', { className: 'gwp-art-tag' }, output.tool) : null,
        output.createdAt ? h('span', { className: 'gwp-art-tag' }, shortMoment(output.createdAt)) : null),
      output.note ? h('span', { className: 'gwp-art-outnote' }, output.note) : null,
      output.path ? h('span', { className: 'gwp-art-outpath' }, output.path) : null)))
}

function AssetCard({ project, asset, reqMap, t, onReview }: {
  project: ProjectView
  asset: ArtAsset
  reqMap: Map<string, RequirementItem>
  t: Translate
  onReview: (asset: ArtAsset, decision: 'accept' | 'rework', note: string) => Promise<void>
}) {
  const status = ART_STATUS[asset.status] || { key: 'art.status.planned', tone: 'neutral' as Tone }
  const isReview = asset.status === 'review'
  const outputs = Array.isArray(asset.outputs) ? asset.outputs : []
  const entries: OutputEntry[] = outputs.map((output, index) => ({
    index, output, src: outputSrc(project.path, output.path),
  }))
  const previews = entries.filter((entry) => entry.src)
  const first = previews[0]
  const noteText = typeof asset.note === 'string' ? asset.note.trim() : ''
  const styleBrief = typeof asset.styleBrief === 'string' ? asset.styleBrief.trim() : ''
  const acceptance = typeof asset.acceptance === 'string' ? asset.acceptance.trim() : ''
  const prompt = typeof asset.prompt === 'string' ? asset.prompt.trim() : ''

  const fieldRows: Array<{ key: string; label: string; value: string }> = []
  if (styleBrief) fieldRows.push({ key: 'styleBrief', label: t('art.styleBrief'), value: styleBrief })
  if (acceptance && !isReview) fieldRows.push({ key: 'acceptance', label: t('art.acceptance'), value: acceptance })
  if (prompt) fieldRows.push({ key: 'prompt', label: t('art.prompt'), value: prompt })
  fieldRows.push({
    key: 'pipeline',
    label: t('art.pipelineLabel'),
    value: copy(t, PIPELINE_KEYS[asset.pipeline] || '', asset.pipeline || '—'),
  })
  const needsOutputDetail = isReview && entries.some(({ output, src }) => !src || output.note || output.taskId)

  return h('article', { className: `gwp-art-asset is-${asset.status}`, 'aria-label': `${asset.title}（${t(status.key)}）` },
    h('div', { className: 'gwp-art-asset-main' },
      h(ArtThumb, {
        src: first?.src || null,
        label: first ? (first.output.label || asset.title) : asset.title,
        t,
        size: 'thumb',
      }),
      h('div', { className: 'gwp-art-asset-info' },
        h('div', { className: 'gwp-art-asset-top' },
          h('span', { className: 'gwp-art-id' }, asset.id),
          h('span', { className: `gwp-art-stage is-${status.tone}` }, t(status.key)),
          h('span', { className: 'gwp-art-kind' }, copy(t, KIND_KEYS[asset.kind] || '', asset.kind || ''))),
        h('h4', { className: 'gwp-art-title' }, asset.title),
        reqChips(asset.requirementIds, reqMap),
        asset.purpose ? h('p', { className: 'gwp-art-purpose' }, asset.purpose) : null)),
    isReview
      ? h('div', { className: 'gwp-art-review' },
        previews.length > 0
          ? h('div', { className: 'gwp-art-shots' },
            previews.slice(0, 4).map((entry) => h('div', { key: entry.index, className: 'gwp-art-shot' },
              h(ArtThumb, { src: entry.src, label: entry.output.label || asset.title, t, size: 'shot' }),
              h('span', { className: 'gwp-art-shotcap' }, entry.output.label || `#${entry.index + 1}`))))
          : h('p', { className: 'gwp-art-nopreview' }, t('art.reviewNoPreview')),
        acceptance
          ? h('div', { className: 'gwp-art-acceptance' },
            h('span', null, t('art.acceptance')),
            h('p', null, acceptance))
          : null,
        noteText
          ? h('div', { className: 'gwp-art-note' },
            h('strong', null, asset.status === 'rework' ? t('art.reworkNote') : t('art.assetNote')),
            h('span', null, noteText))
          : null,
        needsOutputDetail
          ? h('details', { className: 'gwp-art-more' },
            h('summary', null, h(Icon, { name: 'chevronRight', size: 10, className: 'gwp-art-chev' }), tf(t, 'art.outputsTitle', { count: String(entries.length) })),
            h('div', { className: 'gwp-art-morebody' }, h(OutputRows, { entries, t })))
          : null,
        h(ReviewControls, {
          t,
          heading: t('art.reviewHeading'),
          hint: t('art.reviewHint'),
          acceptLabel: t('art.accept'),
          reworkLabel: t('review.rework'),
          noteLabel: t('art.reworkNoteLabel'),
          noteError: t('art.reworkNoteTooShort'),
          onSubmit: (decision, note) => onReview(asset, decision, note),
        }))
      : null,
    !isReview && asset.status === 'rework'
      ? h(React.Fragment, null,
        noteText
          ? h('div', { className: 'gwp-art-note' },
            h('strong', null, t('art.reworkNote')),
            h('span', null, noteText))
          : null,
        h('p', { className: 'gwp-art-hint' },
          h(Icon, { name: 'rotate', size: 11 }),
          h('span', null, t('art.reworkHint'))))
      : null,
    !isReview && asset.status === 'needs_decision'
      ? h('p', { className: 'gwp-art-hint' },
        h(Icon, { name: 'target', size: 11 }),
        h('span', null, t('art.needsDecisionHint')))
      : null,
    !isReview && asset.status === 'accepted'
      ? h('p', { className: 'gwp-art-acceptedline' },
        h(Icon, { name: 'check', size: 11 }),
        h('span', null, asset.acceptedAt ? tf(t, 'art.acceptedAt', { date: formatDate(asset.acceptedAt) }) : t('art.status.accepted')))
      : null,
    fieldRows.length > 0 || (!isReview && entries.length > 0)
      ? h('details', { className: 'gwp-art-more' },
        h('summary', null, h(Icon, { name: 'chevronRight', size: 10, className: 'gwp-art-chev' }), t('art.details')),
        h('div', { className: 'gwp-art-morebody' },
          fieldRows.map((row) => h('div', { key: row.key, className: 'gwp-art-fact' },
            h('span', { className: 'gwp-art-factlabel' }, row.label),
            h('p', { className: 'gwp-art-facttext' }, row.value))),
          !isReview && entries.length > 0
            ? h('details', { className: 'gwp-art-more' },
              h('summary', null, h(Icon, { name: 'chevronRight', size: 10, className: 'gwp-art-chev' }), tf(t, 'art.outputsTitle', { count: String(entries.length) })),
              h('div', { className: 'gwp-art-morebody' }, h(OutputRows, { entries, t })))
            : null))
      : null)
}

export interface ArtBoardProps {
  project: ProjectView
  onProject?: (project: ProjectView) => void
  reload?: () => void
  t: Translate
}

export function ArtBoard({ project, onProject, reload, t }: ArtBoardProps) {
  const art = project.art as ArtView | undefined
  const [notice, setNotice] = useState<Notice | null>(null)
  const [pick, setPick] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [decideBusy, setDecideBusy] = useState('')
  const [pickError, setPickError] = useState<Record<string, string>>({})

  if (!art) return null
  const assets = Array.isArray(art.assets) ? art.assets : []
  const decisions = Array.isArray(art.decisions) ? art.decisions : []
  const providers = Array.isArray(art.providers) ? art.providers : []
  const openDecisions = decisions.filter((item) => item.status === 'open')
  const decided = decisions.filter((item) => item.status === 'decided')
  const reqMap = new Map<string, RequirementItem>((project.requirements || []).map((item) => [item.id, item]))
  const activeAssets = assets
    .filter((asset) => asset.status !== 'accepted')
    .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9))
  const acceptedAssets = assets.filter((asset) => asset.status === 'accepted')
  const reviewCount = assets.filter((asset) => asset.status === 'review').length

  const applyProject = (result: any, fallback: string): void => {
    if (result?.project && onProject) onProject(result.project)
    else reload?.()
    setNotice({ kind: 'success', text: result?.message || fallback })
  }

  const submitDecision = async (decision: ArtDecision): Promise<void> => {
    if (decideBusy) return
    const optionId = pick[decision.id]
    if (!optionId) {
      setPickError((prev) => ({ ...prev, [decision.id]: t('art.pickRequired') }))
      return
    }
    setDecideBusy(decision.id)
    setNotice(null)
    try {
      const result: any = await request({
        action: 'decideArt',
        path: project.path,
        decisionId: decision.id,
        optionId,
        note: (notes[decision.id] || '').trim(),
      })
      setPickError((prev) => {
        const next = { ...prev }
        delete next[decision.id]
        return next
      })
      applyProject(result, t('art.decidedNotice'))
    } catch (err) {
      setNotice({ kind: 'error', text: `${t('art.actionError')}${err instanceof Error ? err.message : String(err)}` })
    } finally {
      setDecideBusy('')
    }
  }

  const submitAssetReview = async (asset: ArtAsset, decision: 'accept' | 'rework', note: string): Promise<void> => {
    setNotice(null)
    const result: any = await request({
      action: 'reviewArt',
      path: project.path,
      assetId: asset.id,
      decision,
      note,
    })
    applyProject(result, decision === 'accept' ? t('art.reviewAccepted') : t('art.reviewReworked'))
  }

  const stateOf = (provider: ArtProviderView) => PROVIDER_STATE[String(provider.state)] || PROVIDER_STATE.unknown

  const providerTone = (tone: string): string => tone === 'ok' ? 'ready' : tone === 'ai' ? 'info' : tone === 'warn' ? 'warn' : 'muted'
  const providerPills = providers.length > 0
    ? h('div', { className: 'gwp-art-entry-pills' },
      providers.map((provider) => {
        const state = stateOf(provider)
        return h('span', {
          key: provider.id,
          className: `gwp-art-provider-pill is-tone-${providerTone(state.tone)}`,
          title: [provider.label, t(state.key), provider.detail].filter(Boolean).join(' · '),
        }, `${provider.label} ${t(state.key)}`)
      }))
    : null
  const providerBody = providers.length > 0
    ? h('div', { className: 'gwp-art-providers' },
      h('div', { className: 'gwp-art-subhead' },
        h(Icon, { name: 'target', size: 12 }),
        t('art.providersTitle'),
        h('span', { className: 'gwp-art-tag' }, t('art.readOnly'))),
      providers.map((provider) => {
        const state = stateOf(provider)
        return h('div', { key: provider.id, className: 'gwp-art-provider' },
          h('div', { className: 'gwp-art-provider-top' },
            h('span', { className: 'gwp-art-provider-label' }, provider.label),
            h('span', { className: `gwp-art-provider-state is-${state.tone}` }, t(state.key))),
          provider.detail ? h('p', { className: 'gwp-art-provider-detail' }, provider.detail) : null,
          provider.nextStep
            ? h('details', { className: 'gwp-art-more' },
              h('summary', null, h(Icon, { name: 'chevronRight', size: 10, className: 'gwp-art-chev' }), t('art.providerHow')),
              h('div', { className: 'gwp-art-morebody' }, h('p', { className: 'gwp-art-facttext' }, provider.nextStep)))
            : null)
      }),
      h('p', { className: 'gwp-art-provider-note' },
        h(Icon, { name: 'alert', size: 10 }),
        h('span', null, t('art.providerScope'))))
    : null
  const compact = assets.length === 0 && openDecisions.length === 0 && decided.length === 0

  if (compact) {
    return h('section', { className: 'gwp-card gwp-art is-compact', 'aria-label': t('art.title') },
      notice
        ? h('div', { className: `gwp-notice is-${notice.kind}`, role: notice.kind === 'error' ? 'alert' : 'status' },
          h(Icon, { name: notice.kind === 'error' ? 'alert' : 'check', size: 12 }),
          h('span', null, notice.text))
        : null,
      h('details', { className: 'gwp-art-entry' },
        h('summary', null,
          h('span', { className: 'gwp-art-entry-ico', 'aria-hidden': 'true' }, h(Icon, { name: 'image', size: 15 })),
          h('strong', { className: 'gwp-art-entry-title' }, t('art.title')),
          h('span', { className: 'gwp-art-entry-count' }, t('art.zeroAssets')),
          providerPills,
          h(Icon, { name: 'chevronDown', size: 11, className: 'gwp-art-entry-chev' })),
        h('div', { className: 'gwp-art-entry-body' },
          h('p', { className: 'gwp-art-empty' },
            h(Icon, { name: 'image', size: 15 }),
            h('span', null, t('art.empty'))),
          providerBody)))
  }

  return h('section', { className: 'gwp-card gwp-art', 'aria-label': t('art.title') },
    h('div', { className: 'gwp-section-head' },
      h('div', { className: 'gwp-section-titlewrap' },
        h('span', { className: 'gwp-icon-tile is-rose', 'aria-hidden': 'true' }, h(Icon, { name: 'image', size: 16 })),
        h('div', { className: 'gwp-section-copy' },
          h('h3', { className: 'gwp-section-title' }, t('art.title')),
          h('span', { className: 'gwp-section-sub' }, t('art.sub')))),
      (openDecisions.length > 0 || reviewCount > 0)
        ? h('div', { className: 'gwp-art-pills' },
          openDecisions.length > 0
            ? h('span', { className: 'gwp-art-pill is-wait' }, tf(t, 'art.pillDecisions', { count: String(openDecisions.length) }))
            : null,
          reviewCount > 0
            ? h('span', { className: 'gwp-art-pill is-review' }, tf(t, 'art.pillReviews', { count: String(reviewCount) }))
            : null)
        : null),
    notice
      ? h('div', { className: `gwp-notice is-${notice.kind}`, role: notice.kind === 'error' ? 'alert' : 'status' },
        h(Icon, { name: notice.kind === 'error' ? 'alert' : 'check', size: 12 }),
        h('span', null, notice.text))
      : null,
    openDecisions.length > 0
      ? h('div', { className: 'gwp-art-open' },
        h('div', { className: 'gwp-art-subhead' },
          h(Icon, { name: 'target', size: 12 }),
          t('art.decisionsOpen'),
          h('span', { className: 'gwp-art-count' }, String(openDecisions.length))),
        openDecisions.map((decision) => {
          const busy = decideBusy === decision.id
          const pickedId = pick[decision.id] || ''
          const note = notes[decision.id] || ''
          const err = pickError[decision.id] || ''
          const options = Array.isArray(decision.options) ? decision.options : []
          const pickedOption = options.find((option) => option.id === pickedId) || null
          return h('div', { key: decision.id, className: 'gwp-art-decision' },
            h('div', { className: 'gwp-art-decision-top' },
              h('span', { className: 'gwp-art-id' }, decision.id),
              h('strong', { className: 'gwp-art-decision-title' }, decision.title)),
            decision.question ? h('p', { className: 'gwp-art-question' }, decision.question) : null,
            reqChips(decision.requirementIds, reqMap),
            h('div', { className: 'gwp-art-options', role: 'radiogroup', 'aria-label': decision.title },
              options.map((option) => {
                const selected = pickedId === option.id
                const recommended = decision.recommendedOptionId === option.id
                const preview = previewOf(project.path, option.preview)
                return h('button', {
                  key: option.id,
                  type: 'button',
                  role: 'radio',
                  'aria-checked': selected,
                  className: `gwp-art-option${selected ? ' is-selected' : ''}`,
                  disabled: busy,
                  onClick: () => {
                    if (busy) return
                    setPickError((prev) => {
                      if (!prev[decision.id]) return prev
                      const next = { ...prev }
                      delete next[decision.id]
                      return next
                    })
                    setPick((prev) => ({ ...prev, [decision.id]: option.id }))
                  },
                },
                  h('span', { className: 'gwp-art-optdot', 'aria-hidden': 'true' }, selected ? h(Icon, { name: 'check', size: 9 }) : null),
                  h('span', { className: 'gwp-art-optmain' },
                    h('span', { className: 'gwp-art-opt-top' },
                      h('span', { className: 'gwp-art-opt-label' }, option.label),
                      recommended
                        ? h('span', { className: 'gwp-art-recommend' }, h(Icon, { name: 'sparkles', size: 9 }), t('art.recommended'))
                        : null),
                    option.summary ? h('span', { className: 'gwp-art-opt-sum' }, option.summary) : null,
                    option.tradeoffs
                      ? h('span', { className: 'gwp-art-opt-trade' }, h('em', null, t('art.tradeoffs')), option.tradeoffs)
                      : null,
                    preview.src
                      ? h(ArtThumb, { src: preview.src, label: option.label, t, size: 'shot' })
                      : preview.text
                        ? h('span', { className: 'gwp-art-previewtext', title: preview.text }, preview.text)
                        : null))
              })),
            h('div', { className: 'gwp-art-decide' },
              h('label', { className: 'gwp-art-notelabel' },
                h('span', null, t('art.decisionNoteLabel')),
                h('textarea', {
                  className: 'gwp-textarea gwp-art-note',
                  rows: 2,
                  maxLength: 1000,
                  value: note,
                  disabled: busy,
                  placeholder: t('art.decisionNotePlaceholder'),
                  onInput: (event: any) => {
                    const value = String(event?.currentTarget?.value ?? '')
                    setNotes((prev) => ({ ...prev, [decision.id]: value }))
                  },
                })),
              pickedOption
                ? h('p', { className: 'gwp-art-picked' }, h(Icon, { name: 'check', size: 11 }), h('span', null, tf(t, 'art.pickedChoice', { label: pickedOption.label })))
                : h('p', { className: 'gwp-art-picked is-empty' }, t('art.pickFirst')),
              err
                ? h('div', { className: 'gwp-notice is-error gwp-art-pickerror', role: 'alert' },
                  h(Icon, { name: 'alert', size: 12 }), h('span', null, err))
                : null,
              h('div', { className: 'gwp-art-confirmrow' },
                h('button', {
                  type: 'button',
                  className: 'gwp-actionbtn is-primary gwp-art-confirm',
                  disabled: busy || !pickedId,
                  'aria-busy': busy ? 'true' : undefined,
                  onClick: () => { void submitDecision(decision) },
                },
                  busy
                    ? [h('span', { key: 'sp', className: 'gwp-btn-spinner', 'aria-hidden': 'true' }), t('art.deciding')]
                    : t('art.decideConfirm')),
                h('span', { className: 'gwp-art-decide-hint' }, t('art.decideHint')))))
        }))
      : null,
    assets.length > 0
      ? h('div', { className: 'gwp-art-assets' },
        activeAssets.map((asset) => h(AssetCard, {
          key: asset.id, project, asset, reqMap, t, onReview: submitAssetReview,
        })),
        acceptedAssets.length > 0
          ? h('details', { className: 'gwp-art-fold' },
            h('summary', null,
              h(Icon, { name: 'chevronRight', size: 10, className: 'gwp-art-chev' }),
              h('span', { className: 'gwp-art-fold-summarytext' }, tf(t, 'art.acceptedFold', { count: String(acceptedAssets.length) })),
              h('span', { className: 'gwp-art-count' }, String(acceptedAssets.length))),
            h('div', { className: 'gwp-art-foldbody' },
              acceptedAssets.map((asset) => h(AssetCard, {
                key: asset.id, project, asset, reqMap, t, onReview: submitAssetReview,
              }))))
          : null)
      : h('div', { className: 'gwp-art-emptyrow' },
        h(Icon, { name: 'image', size: 13 }),
        h('span', null, t('art.emptyInline'))),
    decided.length > 0
      ? h('details', { className: 'gwp-art-fold' },
        h('summary', null,
          h(Icon, { name: 'chevronRight', size: 10, className: 'gwp-art-chev' }),
          h('span', { className: 'gwp-art-fold-summarytext' }, t('art.decidedTitle')),
          h('span', { className: 'gwp-art-count' }, String(decided.length))),
        h('div', { className: 'gwp-art-foldbody' },
          decided.map((decision) => {
            const options = Array.isArray(decision.options) ? decision.options : []
            const chosen = options.find((option) => option.id === decision.chosenOptionId) || null
            return h('div', { key: decision.id, className: 'gwp-art-decided' },
              h('div', { className: 'gwp-art-decided-top' },
                h('span', { className: 'gwp-art-id' }, decision.id),
                h('strong', { className: 'gwp-art-decided-title' }, decision.title)),
              h('p', { className: 'gwp-art-decided-choice' },
                h('span', { className: 'gwp-art-fieldlabel' }, t('art.decidedChoice')),
                h('span', null, chosen ? chosen.label : (decision.chosenOptionId || t('art.noChoice')))),
              chosen?.summary ? h('p', { className: 'gwp-art-decided-sum' }, h('span', { className: 'gwp-art-fieldlabel' }, t('art.summaryLabel')), h('span', null, chosen.summary)) : null,
              decision.note
                ? h('p', { className: 'gwp-art-decided-note' }, h('span', { className: 'gwp-art-fieldlabel' }, t('art.yourNote')), h('span', null, decision.note))
                : null,
              decision.decidedAt ? h('span', { className: 'gwp-art-decided-date' }, formatDate(decision.decidedAt)) : null)
          })))
      : null,
    providerBody
      ? h('details', { className: 'gwp-art-providers-fold' },
        h('summary', { className: 'gwp-art-provider-summary' },
          h(Icon, { name: 'target', size: 12 }),
          h('span', { className: 'gwp-art-provider-summarytext' }, t('art.providersTitle')),
          providerPills,
          h(Icon, { name: 'chevronDown', size: 11, className: 'gwp-art-pf-chev' })),
        providerBody)
      : null)
}
