/** Schema-driven form controls: choice cards, repeatable rows, field editor. */

import { h } from '../runtime'
import { Icon } from './icons'
import { Btn, IconButton } from './base'
import { cx, tf } from '../helpers'

export function ChoiceCards({ t, options, value, onChange, disabled = false, compact = false }) {
  return h('div', { className: `gw-choice-grid ${compact ? 'is-compact' : ''}`.trim() },
    options.map((option) => h('button', {
      key: String(option.value),
      type: 'button',
      className: cx('gw-choice', value === option.value && 'is-selected', option.tone && `tone-${option.tone}`, option.disabled && 'is-disabled'),
      onClick: () => { if (!disabled && !option.disabled) onChange?.(option.value) },
      disabled: disabled || Boolean(option.disabled),
      'aria-pressed': value === option.value,
    },
      h('span', { className: 'gw-choice-radio', 'aria-hidden': true }, value === option.value ? h('span', { className: 'gw-choice-dot' }) : null),
      h('span', { className: 'gw-choice-body' },
        h('span', { className: 'gw-choice-head' },
          h('strong', null, option.label || option.title),
          (option.difficulty || option.level) ? h('span', {
            className: 'gw-diff', title: tf(t, 'wizard.stars', { level: option.difficulty || option.level }),
            'aria-label': tf(t, 'wizard.stars', { level: option.difficulty || option.level }),
          }, '★'.repeat(option.difficulty || option.level), '☆'.repeat(Math.max(0, 3 - (option.difficulty || option.level)))) : null),
        option.tagline ? h('span', { className: 'gw-choice-tagline' }, option.tagline) : null,
        option.description ? h('span', { className: 'gw-choice-desc' }, option.description) : null,
        option.note ? h('span', { className: 'gw-choice-note' }, option.note) : null,
        option.example && !compact ? h('span', { className: 'gw-choice-example' }, option.example) : null))))
}

export function RowsEditor({ t, field, value, onChange, readOnly }) {
  const rows = Array.isArray(value) ? value : []
  const update = (rowIndex, key, nextValue) => {
    onChange(rows.map((row, index) => index === rowIndex ? { ...row, [key]: nextValue } : row))
  }
  const add = () => { if (rows.length < field.maxItems) onChange([...rows, { a: '', b: '' }]) }
  const remove = (rowIndex) => { if (rows.length > field.minItems) onChange(rows.filter((_, index) => index !== rowIndex)) }
  return h('div', { className: 'gw-rows' },
    rows.map((row, rowIndex) => h('div', { key: rowIndex, className: cx('gw-row-item', readOnly && 'is-readonly') },
      h('div', { className: 'gw-row-top' },
        h('span', { className: 'gw-row-index' }, tf(t, 'form.row', { n: rowIndex + 1 })),
        !readOnly && rows.length > field.minItems ? h(IconButton, {
          icon: 'minus', label: `${t('form.removeRow')} ${rowIndex + 1}`,
          onClick: () => remove(rowIndex), className: 'gw-row-remove', size: 15,
        }) : null),
      h('div', { className: `gw-row-grid ${field.itemLabels.length === 1 ? 'is-single' : ''}`.trim() },
        field.itemLabels.map((label, column) => {
          const key = column === 0 ? 'a' : 'b'
          return h('label', { key, className: 'gw-subfield' },
            h('span', { className: 'gw-subfield-label' }, label),
            h('textarea', {
              className: 'gw-input gw-textarea', rows: 2,
              value: row?.[key] || '',
              placeholder: field.placeholders?.[column] || '',
              readOnly: Boolean(readOnly), disabled: Boolean(readOnly),
              'aria-label': `${field.label} · ${label} · ${tf(t, 'form.row', { n: rowIndex + 1 })}`,
              onChange: (event) => update(rowIndex, key, event.target.value),
            }))
        })))),
    !readOnly && rows.length < field.maxItems
      ? h('div', { className: 'gw-row-add' }, h(Btn, { kind: 'ghost', size: 'sm', icon: 'plus', onClick: add }, t('form.addRow')))
      : null)
}

export function FieldEditor({ t, field, value, onChange, readOnly }) {
  const label = field.label
  return h('div', { className: cx('gw-field', readOnly && 'is-readonly') },
    h('div', { className: 'gw-field-head' },
      h('div', { className: 'gw-field-label' },
        h('span', null, label),
        field.required ? h('em', { className: 'gw-required' }, t('common.required')) : h('span', { className: 'gw-optional' }, t('common.optional'))),
      field.draftHint ? h('span', { className: 'gw-draft-hint' }, h(Icon, { name: 'sparkles', size: 13 }), field.draftHint) : null),
    field.help ? h('p', { className: 'gw-field-help' }, field.help) : null,
    field.type === 'text'
      ? h('input', {
        className: 'gw-input', value: value || '', placeholder: field.placeholder || '',
        readOnly: Boolean(readOnly), disabled: Boolean(readOnly), 'aria-label': label,
        onChange: (event) => onChange(event.target.value),
      })
      : field.type === 'textarea'
        ? h('textarea', {
          className: 'gw-input gw-textarea', rows: field.rows || 3, value: value || '',
          placeholder: field.placeholder || '', readOnly: Boolean(readOnly), disabled: Boolean(readOnly),
          'aria-label': label, onChange: (event) => onChange(event.target.value),
        })
        : field.type === 'choice'
          ? h(ChoiceCards, { t, options: field.options || [], value: value || '', onChange, disabled: Boolean(readOnly) })
          : field.type === 'rows'
            ? h(RowsEditor, { t, field, value, onChange, readOnly: Boolean(readOnly) })
            : null)
}
