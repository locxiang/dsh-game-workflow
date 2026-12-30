/**
 * Small-team indie development cadence.
 *
 * A solo/small team does not "finish design, then build, then test". It
 * alternates between cheap experiments, a representative vertical slice and
 * focused production batches. The five beats below are recurring lenses on
 * that loop; the internal G1–G7 records remain the durable bookkeeping format
 * so existing projects keep working.
 */

import type {
  CycleBeatId, CycleBeatView, CycleEvent, CycleView, StageId, WorkflowState,
} from '../shared/contract'
import { STAGES } from './spec'
import { isStudio, studioStageSpecs } from './studio'

const BEATS: Omit<CycleBeatView, 'status'>[] = [
  {
    id: 'discover',
    title: '探索方向',
    short: '方向',
    purpose: '把玩家承诺、边界和最大风险收进一页纸，不先写大而全的设计文档。',
    question: '我们为谁做哪一种快乐，最该先验证的假设是什么？',
    outputs: ['一页方向、参考与不做清单', '接下来要验证的最小可玩假设'],
    stageIds: ['G1', 'G2'],
    loopBack: '试玩暴露问题或新需求出现时，回到这里重画方向与取舍。',
  },
  {
    id: 'prototype',
    title: '玩乐原型',
    short: '原型',
    purpose: '用最便宜的原型验证核心循环；先证明好玩，再谈完整系统。',
    question: '核心循环真的成立吗？继续做、改方向，还是先停下？',
    outputs: ['一条能跑通的最小玩法闭环', '继续/调整/停止的判断依据'],
    stageIds: ['G3'],
    loopBack: '原型证明不了乐趣时，允许改方向或砍范围，再做一版。',
  },
  {
    id: 'validate',
    title: '试玩切片',
    short: '试玩',
    purpose: '做出达到目标品质的垂直切片，并让用户亲手试玩；验收或退回修改。',
    question: '这一小片值得按同样品质扩展吗？哪里要返修？',
    outputs: ['达到目标品质的代表切片', '用户验收或具体返修意见'],
    stageIds: ['G4', 'G5'],
    loopBack: '试玩反馈可以只退回这一片返修，不必重走整条流程。',
  },
  {
    id: 'produce',
    title: '量产迭代',
    short: '量产',
    purpose: '一次只推进一批可验收的切片、内容或美术；每批都要可玩可退回。',
    question: '这一批是否更接近完整体验，而又没有失控扩范围？',
    outputs: ['一批可验收的内容与美术资产', '需求验收记录和下一批返修项'],
    stageIds: ['G6'],
    loopBack: '新需求、返修和美术决策进入下一批，不必推倒已经通过的部分。',
  },
  {
    id: 'ship',
    title: '打磨发布',
    short: '发布',
    purpose: '内容锁定后只修阻断，在目标设备完成发布验收，并接住真实反馈。',
    question: '目标设备上能否稳定发布？真实玩家会怎样反馈？',
    outputs: ['可复现的目标平台构建', '发布检查与下一版复盘'],
    stageIds: ['G7'],
    loopBack: '发布后的真实反馈回到需求池，成为下一轮探索的输入。',
  },
]

function beatOfStage(stage: StageId | 'done'): CycleBeatId | null {
  if (stage === 'done') return null
  return BEATS.find((beat) => beat.stageIds.includes(stage))?.id ?? null
}

function stageSpec(state: WorkflowState, stageId: StageId) {
  return (isStudio(state) ? studioStageSpecs() : STAGES).find((item) => item.id === stageId)
}

/** Derive the current iteration without mutating legacy state. */
export function currentIteration(state: WorkflowState): number {
  const archived = state.archive?.workOrders?.length ?? 0
  const stageReworks = Object.values(state.stages ?? {}).reduce((sum, stage) => sum + Math.max(0, stage.reworkCount ?? 0), 0)
  const sliceReworks = (state.studio?.slices ?? []).reduce((sum, slice) => sum + Math.max(0, slice.rounds ?? 0), 0)
  // A rework round is logged both on the stage/slice and in the archive, so
  // only count the durable delivery attempts, not both.
  const rounds = archived + stageReworks + Math.max(0, sliceReworks - stageReworks)
  return Math.max(1, rounds + 1)
}

export function buildCycleView(state: WorkflowState, currentTitle = ''): CycleView {
  const stageId = state.currentStage
  const activeBeat = beatOfStage(stageId)
  let seenActive = false
  const beats: CycleBeatView[] = BEATS.map((beat) => {
    const allPassed = beat.stageIds.every((id) => Boolean(state.stages?.[id]?.passedAt))
    let status: CycleBeatView['status'] = 'later'
    if (allPassed && !state.completedAt) status = 'done'
    else if (beat.id === activeBeat) {
      status = 'active'
      seenActive = true
    } else if (state.completedAt && allPassed) status = 'done'
    else if (seenActive) status = 'later'
    else if (!allPassed) {
      status = 'next'
      seenActive = true
    }
    return { ...beat, status }
  })

  const completed = Boolean(state.completedAt) || stageId === 'done'
  const loopHint = completed
    ? '这一版已发布。把真实反馈收进需求池，下一版从探索方向开始新一圈。'
    : activeBeat === 'produce'
      ? '量产不是一次做完：验收一批，再决定下一批；有问题只退回这一批。'
      : activeBeat === 'validate'
        ? '试玩后可以整体通过、只返修某一片，或退回原型方向；不是只能一路往前。'
        : activeBeat === 'prototype'
          ? '原型允许失败：带着学到的东西回到方向，或改范围再做一版。'
          : '方向、原型和需求会来回校准；先做最小可验证的事，不必等到某一步才开始听玩家反馈。'

  return {
    iteration: currentIteration(state),
    stageId,
    stageLabel: currentTitle || (stageId === 'done' ? '全部完成' : stageSpec(state, stageId)?.title || stageId),
    activeBeat,
    beats,
    events: [...(state.journal ?? [])].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 24),
    loopHint,
  }
}

export function makeCycleEvent(
  input: Omit<CycleEvent, 'id' | 'at'>,
  now: string,
): CycleEvent {
  return {
    id: `E-${now.replace(/[-:.TZ]/g, '').slice(0, 14)}-${Math.random().toString(36).slice(2, 6)}`,
    at: now,
    ...input,
  }
}

/** Keep the append-only journal bounded in state while exposing recent rounds. */
export function appendCycleEvent(state: WorkflowState, event: CycleEvent): void {
  state.journal = [...(state.journal ?? []), event].slice(-80)
}

