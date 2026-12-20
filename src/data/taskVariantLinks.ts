import { TASK_LIBRARY } from './library';
import { getTaskVariant, saveSharedTaskVariant, type TaskVariant, type TaskVariantDraft } from './taskVariants';

const MAX_BYTES = 128 * 1024;
const MAX_TOKEN = 182_000;
const ID = /^[a-z0-9][a-z0-9_-]{0,127}$/i;
const REVISION = /^(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[a-f0-9]{64})$/i;
const BLOCK_KINDS = ['original', 'info', 'text', 'scale', 'rules', 'comment', 'state', 'mood'];

type RecordValue = Record<string, unknown>;
const isRecord = (value: unknown): value is RecordValue =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isFlag = (value: unknown) => typeof value === 'boolean';
const isId = (value: unknown) => isText(value) && ID.test(value) && !(value in Object.prototype);
const optional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value);
const validPrompt = (value: unknown): value is RecordValue =>
  isRecord(value) && ['title', 'description', 'example'].every((key) => isText(value[key])) &&
  optional(value.edited, (edited) => isRecord(edited) &&
    Object.keys(edited).every((key) => ['title', 'description', 'example'].includes(key) && edited[key] === true)) &&
  optional(value.sourceIndex, (index) => typeof index === 'number' && Number.isSafeInteger(index) && index >= 0) &&
  optional(value.copyId, isId) &&
  optional(value.repeatAnswers, isFlag) &&
  optional(value.answers, (answers) => Array.isArray(answers) && answers.length >= 2 &&
    answers.every((answer) => isText(answer) && answer.trim() === answer && answer.length > 0) &&
    new Set(answers).size === answers.length);

function validSettings(value: unknown): boolean {
  return isRecord(value) && optional(value.form, isText) && optional(value.completionText, isText) &&
    ['examples', 'singlePage', 'comment', 'state'].every((key) => optional(value[key], isFlag)) &&
    optional(value.schedule, (schedule) => isRecord(schedule) && isFlag(schedule.permanent) &&
      [schedule.limit, schedule.days].every((number) =>
        typeof number === 'number' && Number.isSafeInteger(number) && number >= 0));
}

function validDraft(value: unknown): value is TaskVariantDraft {
  if (!isRecord(value) || !TASK_LIBRARY.some(({ id }) => id === value.baseId)) return false;
  if (!['title', 'cardDescription', 'description', 'goal', 'rules'].every((key) => isText(value[key]))) return false;
  if (!['duration', 'age'].every((key) => optional(value[key], isText))) return false;
  if (!['ordered', 'rulesEdited'].every((key) => optional(value[key], isFlag))) return false;
  if (value.structureVersion !== undefined && value.structureVersion !== 2) return false;
  if (!optional(value.settings, validSettings)) return false;
  if (!Array.isArray(value.blocks) || !value.blocks.length) return false;
  return new Set(value.blocks.map((block: unknown) => isRecord(block) ? block.id : undefined)).size === value.blocks.length &&
    value.blocks.every((block: unknown) => validPrompt(block) && isId(block.id) &&
      isText(block.kind) && BLOCK_KINDS.includes(block.kind) && optional(block.sourceId, isId) &&
      optional(block.min, (min) => min === 1) && optional(block.low, isText) && optional(block.high, isText) &&
      optional(block.groups, (groups) => Array.isArray(groups) && groups.every(validPrompt)));
}

function encode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode(token: string): Uint8Array {
  return Uint8Array.from(atob(token.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const blob = new Blob([bytes.slice().buffer]);
  const reader = blob.stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const output = new Uint8Array(MAX_BYTES);
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return output.subarray(0, length);
      if (length + value.length > MAX_BYTES) throw new Error('Вариант слишком большой');
      output.set(value, length);
      length += value.length;
    }
  } finally {
    await reader.cancel();
  }
}

function snapshot(variant: TaskVariantDraft): TaskVariantDraft {
  const { baseId, title, cardDescription, description, goal, rules, rulesEdited, ordered, duration, age, settings, blocks } = variant;
  return { structureVersion: variant.structureVersion, baseId, title, cardDescription, description, goal, rules, rulesEdited, ordered, duration, age, settings, blocks };
}

/** Ссылка хранит только бланк. Ответы, получатели и сообщения остаются в исходном браузере. */
export async function taskVariantShareUrl(variant: TaskVariant): Promise<string> {
  const draft = snapshot(variant);
  const encoder = new TextEncoder();
  // У сохранённых до появления ревизий вариантов ключ определяется содержимым бланка.
  const revision = variant.revision ?? Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(draft)))),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
  const bytes = encoder.encode(JSON.stringify({ revision, draft }));
  if (bytes.length > MAX_BYTES) throw new Error('Вариант слишком большой');
  const compressed = typeof CompressionStream === 'function'
    ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
    : undefined;
  const token = compressed && compressed.length < bytes.length ? `1z${encode(compressed)}` : `1r${encode(bytes)}`;
  return `${window.location.href.split('#')[0]}#/tasks/shared/${token}`;
}

export async function importTaskVariantLink(token: string): Promise<TaskVariant> {
  if (token.length > MAX_TOKEN || !/^1[zr][a-zA-Z0-9_-]+$/.test(token)) throw new Error('Некорректная ссылка');
  const encoded = decode(token.slice(2));
  const bytes = token[1] === 'z' ? await inflate(encoded) : encoded;
  if (bytes.length > MAX_BYTES) throw new Error('Вариант слишком большой');
  const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!isRecord(value) || !isText(value.revision) || !REVISION.test(value.revision) || !validDraft(value.draft)) {
    throw new Error('Некорректный вариант задания');
  }
  const draft = snapshot(value.draft);
  // Повторное открытие того же снимка сохраняет предыдущий импорт и внесённые после него изменения.
  const id = `variant-shared-${value.revision}`;
  const existing = getTaskVariant(id);
  return existing && !existing.deleted ? existing : saveSharedTaskVariant(draft, id, value.revision);
}
