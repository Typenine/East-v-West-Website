'use client';

import { useEffect, useRef, useState } from 'react';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Label from '@/components/ui/Label';
import Select from '@/components/ui/Select';
import Button from '@/components/ui/Button';
import { POLL_QUESTION_TYPES, THRESHOLD_LABELS, VOTE_TYPE_LABELS } from '@/components/admin/votes/constants';
import { AlertBanner, SectionBlock } from '@/components/admin/votes/ui';
import {
  applyQuestionTypeDefaults,
  defaultRound,
  duplicateQuestion,
  initialBuilderState,
  newQuestion,
  questionNeedsChoicesLocked,
  questionNeedsGrid,
  questionNeedsOptions,
  type BuilderState,
  type QuestionDef,
  type RoundDef,
  type Suggestion,
} from '@/components/admin/votes/types';
import { buildSubmitBody, validateBuilderState } from '@/lib/votes/poll-builder';

async function parseApiJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(
      'The server returned an unexpected response (not JSON). If you are admin-only without a team login, refresh and try again — or log in with your team PIN.',
    );
  }
}

export type PollCreateResult = { published: boolean };

type CreatePollWizardProps = {
  suggestions: Suggestion[];
  suggestionsLoading: boolean;
  onCancel: () => void;
  onCreated: (result?: PollCreateResult) => void;
  mode?: 'create' | 'edit';
  pollId?: string;
  initialState?: BuilderState;
  canEditQuestions?: boolean;
  onSaved?: () => void;
};

function usesFormalRounds(state: BuilderState): boolean {
  return state.useFormalRounds && state.rounds.length > 0;
}

async function publishNewPoll(pollId: string, state: BuilderState): Promise<void> {
  const body = usesFormalRounds(state)
    ? { action: 'open_round', roundNumber: 1 }
    : { action: 'open_poll' };
  const res = await fetch(`/api/votes/${pollId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = (await parseApiJson(res)) as { error?: string };
    throw new Error(
      data.error ?? 'Poll saved as draft, but publishing failed. Use Publish poll on the card below.',
    );
  }
}

/** Grouped <optgroup> question-type selector used inside each question card. */
function QuestionTypeSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (type: string) => void;
}) {
  const groups = questionTypeGroups();
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      {[...groups.entries()].map(([group, types]) => (
        <optgroup key={group} label={group}>
          {types.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}

/** Compact, read-only depiction of how a question's answer area will look. */
function AnswerPreview({ q }: { q: QuestionDef }) {
  const type = q.questionType;
  if (questionNeedsGrid(type)) {
    const rows = q.gridRows.filter((r) => r.text.trim()).length || q.gridRows.length;
    const cols = q.options.filter((o) => o.text.trim()).length || q.options.length;
    return <p className="mt-1 text-xs text-[var(--muted)]">{rows} rows × {cols} columns</p>;
  }
  if (questionNeedsOptions(type) || type === 'yes_no') {
    const multi = type === 'checkboxes' || type === 'checkbox_grid';
    const opts = q.options.map((o) => o.text.trim()).filter(Boolean);
    const shown = (opts.length ? opts : ['Option 1', 'Option 2']).slice(0, 4);
    return (
      <ul className="mt-1.5 space-y-1">
        {shown.map((o, i) => (
          <li key={i} className="flex items-center gap-2 text-xs text-[var(--muted)]">
            <span className={`inline-block h-3 w-3 shrink-0 border border-[var(--muted)] opacity-60 ${multi ? 'rounded-[3px]' : 'rounded-full'}`} />
            <span className="truncate">{o}</span>
          </li>
        ))}
        {opts.length > 4 ? <li className="pl-5 text-xs text-[var(--muted)]">+{opts.length - 4} more</li> : null}
      </ul>
    );
  }
  const hints: Record<string, string> = {
    short_answer: 'Short answer text',
    paragraph: 'Long answer text',
    number: 'Numeric answer',
    email: 'Email address',
    date: 'Calendar date',
    time: 'Time of day',
    file_upload: 'File upload',
    rating: `Scale ${q.ratingMin || '1'}–${q.ratingMax || '10'}`,
  };
  return <p className="mt-1 text-xs italic text-[var(--muted)]">{hints[type] ?? 'Answer'}</p>;
}

/** Collapsed summary card — click anywhere to open it for editing. */
function CollapsedQuestion({
  q,
  index,
  onActivate,
}: {
  q: QuestionDef;
  index: number;
  onActivate: () => void;
}) {
  const typeMeta = POLL_QUESTION_TYPES.find((t) => t.value === q.questionType);
  const isSection = q.questionType === 'section_break';

  if (isSection) {
    return (
      <button
        type="button"
        onClick={onActivate}
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-strong)] px-4 py-3 text-left transition-colors hover:border-[var(--accent)]"
      >
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">Section</div>
        <div className="mt-0.5 text-sm font-semibold text-[var(--text)]">{q.text.trim() || 'Untitled section'}</div>
        {q.description.trim() ? <div className="mt-0.5 text-xs text-[var(--muted)]">{q.description}</div> : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onActivate}
      className="group w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left transition-colors hover:border-[var(--accent)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[var(--muted)]">{index + 1}.</span>
            <span className={`truncate text-sm font-medium ${q.text.trim() ? 'text-[var(--text)]' : 'italic text-[var(--muted)]'}`}>
              {q.text.trim() || 'Untitled question'}
            </span>
            {q.required ? <span className="text-red-400">*</span> : null}
          </div>
          {q.description.trim() ? <div className="mt-0.5 truncate text-xs text-[var(--muted)]">{q.description}</div> : null}
          <AnswerPreview q={q} />
        </div>
        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          {typeMeta?.label}
        </span>
      </div>
    </button>
  );
}

function QuestionEditor({
  q,
  index,
  total,
  priorQuestions,
  suggestions,
  onUpdate: onUpdate,
  onMove,
  onRemove,
  onDuplicate,
}: {
  q: QuestionDef;
  index: number;
  total: number;
  priorQuestions: QuestionDef[];
  suggestions: Suggestion[];
  onUpdate: (patch: Partial<QuestionDef>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  onDuplicate: () => void;
}) {
  const isSection = q.questionType === 'section_break';
  const isGrid = questionNeedsGrid(q.questionType);
  const showOptions = ((questionNeedsOptions(q.questionType) && !isGrid) || q.questionType === 'yes_no');
  const lockOptions = questionNeedsChoicesLocked(q.questionType);
  const priorAnswerable = priorQuestions
    .map((pq, pi) => ({ pq, pi }))
    .filter(({ pq }) => pq.questionType !== 'section_break');
  const conditionParent =
    q.conditionQuestionIndex !== ''
      ? priorQuestions[parseInt(q.conditionQuestionIndex, 10)]
      : null;
  const conditionParentOpts =
    conditionParent && (questionNeedsOptions(conditionParent.questionType) || conditionParent.questionType === 'yes_no')
      ? conditionParent.options.filter((o) => o.text.trim())
      : [];

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border)] border-l-[3px] border-l-[var(--accent)] bg-[var(--surface)] shadow-[var(--shadow-soft)]">
      <div className="p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Label>{isSection ? 'Section title' : 'Question'} {!isSection && <span className="text-red-400">*</span>}</Label>
            <Input
              value={q.text}
              onChange={(e) => onUpdate({ text: e.target.value })}
              placeholder={isSection ? 'e.g. Travel & lodging' : 'What do you want to ask?'}
            />
          </div>
          <div className="w-full sm:w-52 sm:shrink-0">
            <Label>Type</Label>
            <QuestionTypeSelect
              value={q.questionType}
              onChange={(type) => onUpdate(applyQuestionTypeDefaults(q, type))}
            />
          </div>
        </div>

        {!isSection && (
          <div>
            <Label>Help text</Label>
            <Input value={q.description} onChange={(e) => onUpdate({ description: e.target.value })} placeholder="Optional context shown below the question" />
          </div>
        )}

        {!isSection && (q.questionType === 'yes_no' || (showOptions && !isGrid)) && <div className="grid gap-2 sm:grid-cols-2">
          {q.questionType === 'yes_no' && <div><Label>Link proposal</Label><Select value={q.linkedSuggestionId ?? ''} onChange={e => onUpdate({ linkedSuggestionId: e.target.value || undefined })}><option value="">None</option>{suggestions.map(s => <option key={s.id} value={s.id}>{s.title || s.content.slice(0,80)}</option>)}</Select></div>}
          <div><Label>Decision threshold</Label><Select value={q.thresholdType ?? ''} onChange={e => onUpdate({ thresholdType: e.target.value || undefined })}><option value="">Not specified / advisory</option><option value="majority">Majority</option><option value="supermajority">Supermajority</option><option value="plurality">Plurality</option><option value="admin_defined">Custom number of votes</option></Select>{q.thresholdType === 'admin_defined' && <Input type="number" min={1} value={q.thresholdValue ?? ''} onChange={e => onUpdate({ thresholdValue: e.target.value })}/>}</div>
        </div>}
        {q.questionType === 'rating' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Min</Label><Input type="number" value={q.ratingMin} onChange={(e) => onUpdate({ ratingMin: e.target.value })} /></div>
              <div><Label>Max</Label><Input type="number" value={q.ratingMax} onChange={(e) => onUpdate({ ratingMax: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Min label</Label><Input value={q.ratingMinLabel} onChange={(e) => onUpdate({ ratingMinLabel: e.target.value })} placeholder="e.g. Strongly disagree" /></div>
              <div><Label>Max label</Label><Input value={q.ratingMaxLabel} onChange={(e) => onUpdate({ ratingMaxLabel: e.target.value })} placeholder="e.g. Strongly agree" /></div>
            </div>
          </div>
        )}

        {q.questionType === 'number' && (
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Min (optional)</Label><Input type="number" value={q.ratingMin} onChange={(e) => onUpdate({ ratingMin: e.target.value })} placeholder="No minimum" /></div>
            <div><Label>Max (optional)</Label><Input type="number" value={q.ratingMax} onChange={(e) => onUpdate({ ratingMax: e.target.value })} placeholder="No maximum" /></div>
          </div>
        )}

        {(q.questionType === 'short_answer' || q.questionType === 'paragraph') && (
          <div>
            <Label>Max characters</Label>
            <Input type="number" value={q.maxLength} onChange={(e) => onUpdate({ maxLength: e.target.value })} placeholder="No limit" />
          </div>
        )}

        {q.questionType === 'file_upload' && (
          <div>
            <Label>Max file size (MB)</Label>
            <Input type="number" min={1} max={50} value={q.maxLength || '10'} onChange={(e) => onUpdate({ maxLength: e.target.value })} />
            <p className="text-xs text-[var(--muted)] mt-1">PDF, Word, Excel, images, and plain text.</p>
          </div>
        )}

        {isGrid && (
          <>
            <div className="space-y-2">
              <Label>Column labels</Label>
              {q.options.map((opt, oi) => (
                <div key={oi} className="flex gap-2 items-center">
                  <span className="text-xs text-[var(--muted)] w-4">{oi + 1}.</span>
                  <Input
                    value={opt.text}
                    onChange={(e) => onUpdate({ options: q.options.map((o, k) => (k === oi ? { text: e.target.value } : o)) })}
                    placeholder={`Column ${oi + 1}`}
                  />
                  {q.options.length > 2 ? (
                    <button type="button" onClick={() => onUpdate({ options: q.options.filter((_, k) => k !== oi) })} className="text-red-400 text-sm">✕</button>
                  ) : null}
                </div>
              ))}
              <button type="button" onClick={() => onUpdate({ options: [...q.options, { text: '' }] })} className="text-xs text-[var(--accent)] hover:underline">+ Add column</button>
            </div>
            <div className="space-y-2">
              <Label>Row labels</Label>
              {q.gridRows.map((row, ri) => (
                <div key={ri} className="flex gap-2 items-center">
                  <span className="text-xs text-[var(--muted)] w-4">{ri + 1}.</span>
                  <Input
                    value={row.text}
                    onChange={(e) => onUpdate({ gridRows: q.gridRows.map((r, k) => (k === ri ? { text: e.target.value } : r)) })}
                    placeholder={`Row ${ri + 1}`}
                  />
                  {q.gridRows.length > 2 ? (
                    <button type="button" onClick={() => onUpdate({ gridRows: q.gridRows.filter((_, k) => k !== ri) })} className="text-red-400 text-sm">✕</button>
                  ) : null}
                </div>
              ))}
              <button type="button" onClick={() => onUpdate({ gridRows: [...q.gridRows, { text: '' }] })} className="text-xs text-[var(--accent)] hover:underline">+ Add row</button>
            </div>
          </>
        )}

        {showOptions && (
          <div className="space-y-2">
            <Label>{q.questionType === 'yes_no' ? 'Answers (fixed)' : 'Answer choices'}</Label>
            {q.options.map((opt, oi) => (
              <div key={oi} className="flex gap-2 items-center">
                <span className="text-xs text-[var(--muted)] w-4">{oi + 1}.</span>
                <Input
                  value={opt.text}
                  disabled={lockOptions}
                  onChange={(e) =>
                    onUpdate({
                      options: q.options.map((o, k) => (k === oi ? { ...o, text: e.target.value } : o)),
                    })
                  }
                  placeholder={q.questionType === 'yes_no' ? undefined : `Choice ${oi + 1}`}
                />
                {!lockOptions && suggestions.length > 0 && <Select aria-label={'Link proposal to choice ' + (oi + 1)} value={opt.linkedSuggestionId ?? ''} onChange={e => onUpdate({ options: q.options.map((o,k) => k === oi ? { ...o, linkedSuggestionId: e.target.value || undefined } : o) })} className="max-w-[45%]"><option value="">No proposal</option>{suggestions.map(s => <option key={s.id} value={s.id}>{s.title || s.content.slice(0,80)}</option>)}</Select>}
                {!lockOptions && q.options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => onUpdate({ options: q.options.filter((_, k) => k !== oi) })}
                    className="text-red-400 text-sm"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            {!lockOptions && (
              <button
                type="button"
                onClick={() => onUpdate({ options: [...q.options, { text: '' }] })}
                className="text-xs text-[var(--accent)] hover:underline"
              >
                + Add choice
              </button>
            )}
            {questionNeedsOptions(q.questionType) && (
              <label className="flex items-center gap-2 text-sm cursor-pointer pt-1">
                <input type="checkbox" checked={q.allowOther} onChange={(e) => onUpdate({ allowOther: e.target.checked })} className="accent-[var(--accent)]" />
                Include &quot;Other&quot; with free-text follow-up
              </label>
            )}
            {showOptions && !lockOptions && (
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={q.shuffleOptions} onChange={(e) => onUpdate({ shuffleOptions: e.target.checked })} className="accent-[var(--accent)]" />
                Shuffle choice order for each voter
              </label>
            )}
          </div>
        )}

        {priorAnswerable.length > 0 && !isSection && (
          <div className="rounded-lg border border-dashed border-[var(--border)] p-3 space-y-2">
            <Label>Conditional logic</Label>
            <p className="text-xs text-[var(--muted)]">Show this question only when a prior answer matches (like Google Forms).</p>
            <Select
              value={q.conditionQuestionIndex}
              onChange={(e) =>
                onUpdate({
                  conditionQuestionIndex: e.target.value,
                  conditionOptionIndex: '',
                  conditionValue: '',
                })
              }
            >
              <option value="">Always show</option>
              {priorAnswerable.map(({ pq, pi }) => (
                <option key={pi} value={String(pi)}>
                  After Q{pi + 1}: {pq.text.trim() || pq.questionType}
                </option>
              ))}
            </Select>
            {q.conditionQuestionIndex !== '' && conditionParentOpts.length > 0 && (
              <Select
                value={q.conditionOptionIndex}
                onChange={(e) => onUpdate({ conditionOptionIndex: e.target.value, conditionValue: '' })}
              >
                <option value="">Any answer to that question</option>
                {conditionParentOpts.map((opt, oi) => (
                  <option key={oi} value={String(oi)}>{opt.text || `Choice ${oi + 1}`}</option>
                ))}
              </Select>
            )}
            {q.conditionQuestionIndex !== '' && conditionParentOpts.length === 0 && conditionParent && (
              <Input
                value={q.conditionValue}
                onChange={(e) => onUpdate({ conditionValue: e.target.value })}
                placeholder="Exact answer text (optional)"
              />
            )}
          </div>
        )}

      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-strong)] px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            title="Move up"
            className="rounded px-2 py-1 text-sm text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30 disabled:hover:bg-transparent"
          >
            ↑
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            title="Move down"
            className="rounded px-2 py-1 text-sm text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30 disabled:hover:bg-transparent"
          >
            ↓
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onDuplicate}
            className="rounded px-2.5 py-1 text-xs text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
          >
            Duplicate
          </button>
          {total > 1 ? (
            <button
              type="button"
              onClick={onRemove}
              className="rounded px-2.5 py-1 text-xs text-red-400 hover:bg-red-500/10"
            >
              Delete
            </button>
          ) : null}
          {!isSection && (
            <>
              <span className="mx-1 h-5 w-px bg-[var(--border)]" />
              <label className="flex cursor-pointer items-center gap-2 px-1 text-sm">
                Required
                <input
                  type="checkbox"
                  checked={q.required}
                  onChange={(e) => onUpdate({ required: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
              </label>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function questionTypeGroups() {
  const groups = new Map<string, (typeof POLL_QUESTION_TYPES)[number][]>();
  for (const t of POLL_QUESTION_TYPES) {
    const list = groups.get(t.group) ?? [];
    list.push(t);
    groups.set(t.group, list);
  }
  return groups;
}

function RoundEditor({
  r,
  i,
  total,
  onUpdate,
  onRemove,
}: {
  r: RoundDef;
  i: number;
  total: number;
  onUpdate: (patch: Partial<RoundDef>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="rounded-lg border border-[var(--border)] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Round {i + 1}</span>
        {total > 1 ? (
          <button type="button" onClick={onRemove} className="text-xs text-red-400 hover:underline">Remove</button>
        ) : null}
      </div>
      <div>
        <Label>Vote type</Label>
        <Select value={r.voteType} onChange={(e) => onUpdate({ voteType: e.target.value })}>
          {Object.entries(VOTE_TYPE_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
      </div>
      {i < total - 1 && (
        <div>
          <Label>Survivors advancing</Label>
          <Input type="number" min={1} value={r.survivorCount} placeholder="e.g. 3" onChange={(e) => onUpdate({ survivorCount: e.target.value })} />
        </div>
      )}
      <div>
        <Label>Threshold</Label>
        <Select value={r.thresholdType} onChange={(e) => onUpdate({ thresholdType: e.target.value })}>
          {Object.entries(THRESHOLD_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
      </div>
    </div>
  );
}

export default function CreatePollWizard({
  suggestions,
  suggestionsLoading,
  onCancel,
  onCreated,
  mode = 'create',
  pollId,
  initialState,
  canEditQuestions = true,
  onSaved,
}: CreatePollWizardProps) {
  const [state, setState] = useState<BuilderState>(initialState ?? initialBuilderState());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const isEdit = mode === 'edit';
  const questionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollToIndex = useRef<number | null>(null);

  const patch = (p: Partial<BuilderState>) => setState((prev) => ({ ...prev, ...p }));

  useEffect(() => {
    const idx = scrollToIndex.current;
    if (idx == null) return;
    scrollToIndex.current = null;
    requestAnimationFrame(() => {
      questionRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [state.questions.length]);

  const handleSubmit = async (intent: 'draft' | 'publish' = 'draft') => {
    const err = isEdit && !canEditQuestions
      ? (!state.title.trim() ? 'Add a poll title.' : null)
      : validateBuilderState(isEdit ? { ...state, useFormalRounds: false } : state);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      if (isEdit && pollId) {
        const body = buildSubmitBody(state, false);
        const res = await fetch(`/api/admin/votes/${pollId}/form`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: body.title,
            description: body.description,
            deadline: body.deadline,
            anonymous: body.anonymous,
            resultVisibility: body.resultVisibility,
            confirmationMessage: body.confirmationMessage,
            responseLimit: body.responseLimit,
            linkedSuggestionIds: body.linkedSuggestionIds,
            questions: canEditQuestions ? body.questions : undefined,
          }),
        });
        if (!res.ok) {
          const data = (await parseApiJson(res)) as { error?: string };
          throw new Error(data.error ?? 'Failed to save poll.');
        }
        (onSaved ?? onCreated)();
        return;
      }
      const res = await fetch('/api/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildSubmitBody(state)),
      });
      const data = (await parseApiJson(res)) as { error?: string; poll?: { id: string } };
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to create poll.');
      }
      const pollIdCreated = data.poll?.id;
      if (intent === 'publish') {
        if (!pollIdCreated) throw new Error('Poll created but id missing — publish from the poll card.');
        await publishNewPoll(pollIdCreated, state);
      }
      onCreated({ published: intent === 'publish' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save poll.');
    } finally {
      setSubmitting(false);
    }
  };

  // New questions are inserted right after whichever card you're editing (or at
  // the end), then become the active/expanded one — matching Google Forms.
  const addQuestion = (type = 'multiple_choice') => {
    const base = Math.min(activeIndex, state.questions.length - 1);
    const insertAt = state.questions.length === 0 ? 0 : base + 1;
    const next = [...state.questions];
    next.splice(insertAt, 0, newQuestion(type));
    scrollToIndex.current = insertAt;
    setActiveIndex(insertAt);
    patch({ questions: next });
  };

  const moveQuestion = (qi: number, dir: -1 | 1) => {
    const j = qi + dir;
    if (j < 0 || j >= state.questions.length) return;
    const next = [...state.questions];
    [next[qi], next[j]] = [next[j], next[qi]];
    setActiveIndex(j);
    patch({ questions: next });
  };

  const removeQuestion = (qi: number) => {
    const next = state.questions.filter((_, j) => j !== qi);
    setActiveIndex(Math.max(0, Math.min(qi, next.length - 1)));
    patch({ questions: next });
  };

  const duplicateQuestionAt = (qi: number) => {
    const next = [...state.questions];
    next.splice(qi + 1, 0, duplicateQuestion(state.questions[qi]));
    scrollToIndex.current = qi + 1;
    setActiveIndex(qi + 1);
    patch({ questions: next });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text)]">{isEdit ? 'Edit poll' : 'New poll'}</h2>
          <p className="text-sm text-[var(--muted)] mt-1">
            {isEdit && !canEditQuestions
              ? 'Responses exist — you can edit title, description, and settings. Questions are locked.'
              : 'Save as draft to review privately, or publish when members should see it on the Vote page.'}
          </p>
        </div>
        <button type="button" onClick={onCancel} className="text-xs text-[var(--muted)] hover:text-red-400 px-2 py-1">Cancel</button>
      </div>

      {error ? <AlertBanner msg={error} onDismiss={() => setError(null)} /> : null}

      <SectionBlock title="Poll info" description="Title and who can respond.">
        <div>
          <Label>Title <span className="text-red-400">*</span></Label>
          <Input value={state.title} onChange={(e) => patch({ title: e.target.value })} placeholder="e.g. 2026 offseason survey" autoFocus />
        </div>
        <div>
          <Label>Description</Label>
          <Textarea value={state.description} onChange={(e) => patch({ description: e.target.value })} placeholder="Optional intro for voters" rows={2} />
        </div>
        <div>
          <Label>Who can respond?</Label>
          {isEdit ? (
            <p className="text-sm text-[var(--muted)] mt-1">
              {state.eligibilityType === 'team' ? 'One per team (12)' : 'One per person (14)'} — cannot change after creation.
            </p>
          ) : (
          <div className="mt-2 grid grid-cols-2 gap-2">
            {([
              { value: 'team', label: 'One per team', sub: '12 teams' },
              { value: 'person', label: 'One per person', sub: '14 people' },
            ] as const).map(({ value, label, sub }) => (
              <button
                key={value}
                type="button"
                onClick={() => patch({ eligibilityType: value })}
                className={`rounded-lg border-2 px-3 py-2.5 text-left ${
                  state.eligibilityType === value ? 'border-[var(--accent)] bg-[var(--accent)]/8' : 'border-[var(--border)]'
                }`}
              >
                <div className="text-sm font-semibold">{label}</div>
                <div className="text-xs text-[var(--muted)]">{sub}</div>
              </button>
            ))}
          </div>
          )}
        </div>
      </SectionBlock>

      {(!isEdit || canEditQuestions) && (
      <SectionBlock title="Questions" description="Click a question to edit it. Use the Type menu inside a question to change how it's answered.">
        <div className="space-y-2.5">
          {state.questions.map((q, qi) => (
            <div key={qi} ref={(el) => { questionRefs.current[qi] = el; }}>
              {qi === activeIndex ? (
                <QuestionEditor
                  q={q}
                  index={qi}
                  total={state.questions.length}
                  priorQuestions={state.questions.slice(0, qi)}
                  suggestions={suggestions}
                  onUpdate={(p) =>
                    patch({
                      questions: state.questions.map((qd, j) => (j === qi ? { ...qd, ...p } : qd)),
                    })
                  }
                  onMove={(dir) => moveQuestion(qi, dir)}
                  onRemove={() => removeQuestion(qi)}
                  onDuplicate={() => duplicateQuestionAt(qi)}
                />
              ) : (
                <CollapsedQuestion q={q} index={qi} onActivate={() => setActiveIndex(qi)} />
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 mt-3 border-t border-dashed border-[var(--border)]">
          <Button type="button" variant="secondary" size="sm" onClick={() => addQuestion('multiple_choice')}>
            + Add question
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => addQuestion('section_break')}>
            + Add section
          </Button>
        </div>
      </SectionBlock>
      )}

      {!isEdit && (
      <SectionBlock title="Formal multi-round ballot" description="Optional: ranked/IRV bracket voting with elimination rounds — separate from the questions above." optional>
        <label className="flex items-start gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={state.useFormalRounds}
            onChange={(e) => patch({ useFormalRounds: e.target.checked })}
            className="accent-[var(--accent)] mt-0.5"
          />
          <span>
            <span className="font-medium">Add a formal voting round</span>
            <span className="block text-xs text-[var(--muted)] mt-0.5">
              Use for league votes that need Borda, IRV, or multi-round elimination. Most polls only need questions above.
            </span>
          </span>
        </label>

        {state.useFormalRounds ? (
          <div className="space-y-3 pt-2 border-t border-[var(--border)]">
            {state.rounds.map((r, i) => (
              <RoundEditor
                key={i}
                r={r}
                i={i}
                total={state.rounds.length}
                onUpdate={(p) => patch({ rounds: state.rounds.map((rd, j) => (j === i ? { ...rd, ...p } : rd)) })}
                onRemove={() => patch({ rounds: state.rounds.filter((_, j) => j !== i) })}
              />
            ))}
            <button
              type="button"
              onClick={() => patch({ rounds: [...state.rounds, defaultRound('select_one')] })}
              className="text-sm text-[var(--accent)] hover:underline"
            >
              + Add round
            </button>
            {state.rounds[0]?.voteType !== 'yes_no' && (
              <div className="space-y-2">
                <Label>Round 1 ballot options</Label>
                {state.round1Options.map((opt, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <span className="text-xs text-[var(--muted)] w-5">{i + 1}.</span>
                    <Input
                      value={opt}
                      onChange={(e) => {
                        const next = [...state.round1Options];
                        next[i] = e.target.value;
                        patch({ round1Options: next });
                      }}
                      placeholder={`Option ${i + 1}`}
                    />
                    <Select aria-label={'Link proposal to round option ' + (i + 1)} value={state.round1SuggestionIds?.[i] ?? ''} onChange={e => patch({ round1SuggestionIds: { ...state.round1SuggestionIds, [i]: e.target.value } })}><option value="">No proposal</option>{suggestions.map(s => <option key={s.id} value={s.id}>{s.title || s.content.slice(0,80)}</option>)}</Select>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => patch({ round1Options: [...state.round1Options, ''] })}
                  className="text-xs text-[var(--accent)] hover:underline ml-7"
                >
                  + Add option
                </button>
              </div>
            )}
          </div>
        ) : null}
      </SectionBlock>
      )}

      <SectionBlock title="Settings" optional>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label>Deadline</Label>
            <Input type="datetime-local" value={state.deadline} onChange={(e) => patch({ deadline: e.target.value })} />
          </div>
          <div>
            <Label>Response cap</Label>
            <Input type="number" min={1} value={state.responseLimit} onChange={(e) => patch({ responseLimit: e.target.value })} placeholder="Unlimited" />
          </div>
        </div>
        <div>
          <Label>When to show results</Label>
          <p className="text-sm text-[var(--muted)]">Results stay private until you publish selected questions or rounds from Results. Closing voting does not publish anything.</p>
        </div>
        <label className="flex items-start gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={state.anonymous} onChange={(e) => patch({ anonymous: e.target.checked })} className="accent-[var(--accent)] mt-0.5" />
          <span>
            <span className="font-medium">Anonymous responses</span>
            <span className="block text-xs text-[var(--muted)] mt-0.5">
              Hides who wrote each text answer from members. Totals (e.g. 8 voted Yes) still show unless you set results to &quot;When I publish&quot; and publish after closing.
            </span>
          </span>
        </label>
        <div>
          <Label>Confirmation message</Label>
          <Textarea value={state.confirmationMessage} onChange={(e) => patch({ confirmationMessage: e.target.value })} rows={2} placeholder="Shown after submit" />
        </div>
        <div>
          <Label>Link suggestions to this ballot</Label>
          <p className="text-xs text-[var(--muted)]">For individual decisions, assign proposals to their questions or choices above. A ballot-level link alone does not determine passage.</p>
          {suggestionsLoading ? (
            <p className="text-sm text-[var(--muted)]">Loading…</p>
          ) : suggestions.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No eligible suggestions.</p>
          ) : (
            <div className="max-h-32 overflow-y-auto rounded-lg border border-[var(--border)] p-2 space-y-1 mt-1">
              {suggestions.map((s) => (
                <label key={s.id} className="flex gap-2 text-sm p-1.5 rounded hover:bg-[var(--surface-strong)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.linkedSuggestionIds.includes(s.id)}
                    onChange={(e) =>
                      patch({
                        linkedSuggestionIds: e.target.checked
                          ? [...state.linkedSuggestionIds, s.id]
                          : state.linkedSuggestionIds.filter((x) => x !== s.id),
                      })
                    }
                    className="accent-[var(--accent)] mt-0.5"
                  />
                  <span>{s.title ?? s.content.slice(0, 80)}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </SectionBlock>

      <div className="sticky bottom-0 pt-3 pb-1 bg-[var(--background)]/95 backdrop-blur-sm border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {!isEdit ? (
          <p className="text-xs text-[var(--muted)]">
            <span className="font-medium text-[var(--text)]">Draft</span> — admins only.
            <span className="mx-1.5">·</span>
            <span className="font-medium text-[var(--text)]">Publish</span> — visible on Vote page.
          </p>
        ) : (
          <span />
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>Cancel</Button>
          {isEdit ? (
            <Button type="button" onClick={() => void handleSubmit('draft')} disabled={submitting}>
              {submitting ? 'Saving…' : 'Save changes'}
            </Button>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={() => void handleSubmit('draft')} disabled={submitting}>
                {submitting ? 'Saving…' : 'Save draft'}
              </Button>
              <Button type="button" onClick={() => void handleSubmit('publish')} disabled={submitting}>
                {submitting ? 'Publishing…' : 'Publish poll'}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
