/** Pure client helpers: formatting, drafts, blueprint summaries. */

import type {
  Blueprint, BlueprintOption, BlueprintSelection, Complexity, FieldSpec, FieldValue,
  ProjectSummary, ProjectView, RowValue, StageView,
} from '../shared/contract'

export type Translator = (key: string) => string

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  try {
    return new Date(value).toLocaleString('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
    })
  } catch {
    return String(value)
  }
}

export function slugify(name: string): string {
  const slug = String(name || '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 42)
  return slug || 'my-game'
}

export function tf(t: Translator, key: string, vars?: Record<string, string | number | null | undefined>): string {
  let text = t(key)
  for (const [name, value] of Object.entries(vars || {})) {
    text = text.replaceAll(`{${name}}`, String(value ?? ''))
  }
  return text
}

export function bpStyleName(B: Blueprint, bp: BlueprintSelection | null | undefined): string {
  if (!bp) return ''
  const archetype = B.archetypes[bp.archetype]
  const dimension = B.dimensions[bp.dimension]
  const perspective = B.perspectives[bp.perspective]
  if (!archetype || !dimension || !perspective) return ''
  if (archetype.id === 'shooter') {
    if (perspective.id === 'firstPerson') return '3D 第一人称射击（FPS）'
    if (perspective.id === 'thirdPerson') return '3D 第三人称射击（TPS）'
    return '2D 俯视射击'
  }
  if (perspective.id === 'isometric') return `${dimension.short ?? ''} 等距 · ${archetype.label}`
  return `${dimension.short ?? ''} ${perspective.short ?? ''} · ${archetype.label}`
}

export function bpComplexity(B: Blueprint, bp: BlueprintSelection): Complexity {
  const candidates: Array<BlueprintOption | undefined> = [
    B.archetypes[bp.archetype],
    B.dimensions[bp.dimension],
    B.perspectives[bp.perspective],
    B.platforms[bp.platform],
    B.lengths[bp.length],
    B.multiplayers[bp.multiplayer],
  ]
  const picks = candidates.filter((option): option is BlueprintOption => Boolean(option))
  const level = Math.max(1, ...picks.map((option) => option.difficulty || 1))
  const reasons = picks
    .filter((option) => (option.difficulty || 1) >= 3 || option.warning)
    .map((option) => option.label)
  return {
    level,
    label: level >= 3 ? '首版挑战较大' : level === 2 ? '需要多一点耐心' : '新手友好',
    reasons,
  }
}

export function valuesFromStage(stage: Pick<StageView, 'fields'> | null | undefined): Record<string, FieldValue> {
  return Object.fromEntries((stage?.fields || []).map((field) => [field.key, field.value]))
}

export function mergeDraft(
  stage: Pick<StageView, 'fields'>,
  draftFields: Record<string, FieldValue> | null | undefined,
): Record<string, FieldValue> {
  return { ...valuesFromStage(stage), ...(draftFields || {}) }
}

export function fieldHasValue(field: FieldSpec, value: FieldValue | undefined): boolean {
  if (field.type === 'rows') {
    return Array.isArray(value) && value.some((item) => String(item?.a || '').trim() || String(item?.b || '').trim())
  }
  return Boolean(String(value || '').trim())
}

export function localMissingFields(
  stage: Pick<StageView, 'fields'>,
  draftFields: Record<string, FieldValue>,
): string[] {
  const values = mergeDraft(stage, draftFields)
  const missing: string[] = []
  for (const field of stage.fields) {
    if (!field.required) continue
    const value = values[field.key]
    if (field.type === 'rows') {
      if (!Array.isArray(value) || value.length < field.minItems) {
        missing.push(field.label)
        continue
      }
      const complete = value.every((item: RowValue) => {
        if (!String(item?.a || '').trim()) return false
        return field.itemLabels.length < 2 || Boolean(String(item?.b || '').trim())
      })
      if (!complete) missing.push(field.label)
    } else if (field.type === 'choice') {
      if (!value || !field.options.some((option) => option.value === value)) missing.push(field.label)
    } else if (!String(value || '').trim()) {
      missing.push(field.label)
    }
  }
  return missing
}

export function summaryFromProject(project: ProjectView): ProjectSummary {
  return {
    path: project.path,
    name: project.name,
    currentStage: project.currentStage,
    currentTitle: project.currentTitle,
    passedCount: project.passedCount,
    totalStages: project.totalStages,
    updatedAt: project.updatedAt,
    lastOpenedAt: new Date().toISOString(),
    completed: project.completed,
  }
}