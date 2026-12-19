import { getCurrentScope, onScopeDispose, toValue, type MaybeRefOrGetter } from 'vue';

/**
 * Toggle handler invoked on matching `keydown`.
 */
export type SidekickHotkeyHandler = (event: KeyboardEvent) => void;

/**
 * Hold-to-talk callbacks invoked on initial `keydown` (`onPress`) and `keyup`/`blur` (`onRelease`).
 */
export interface SidekickHotkeyHoldCallbacks {
  readonly onPress?: (event: KeyboardEvent) => void;
  readonly onRelease?: (event: KeyboardEvent | FocusEvent) => void;
}

/**
 * Handler function or hold-to-talk callback object accepted by `useSidekickHotkey`.
 */
export type SidekickHotkeyHandlerOrCallbacks = SidekickHotkeyHandler | SidekickHotkeyHoldCallbacks;

/**
 * Options for `useSidekickHotkey`.
 */
export interface UseSidekickHotkeyOptions {
  readonly allowInInputs?: boolean;
  readonly preventDefault?: boolean;
  readonly enabled?: MaybeRefOrGetter<boolean>;
  readonly target?: Window | Document | HTMLElement | null;
}

interface ParsedCombo {
  readonly key: string;
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function detectApplePlatform(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform = nav.userAgentData?.platform ?? nav.platform ?? nav.userAgent ?? '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

function parseHotkeyCombo(combo: string): ParsedCombo {
  const parts = combo
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    throw new Error('Sidekick hotkey combo must not be empty.');
  }

  let hasMod = false;
  let ctrl = false;
  let meta = false;
  let shift = false;
  let alt = false;
  let primaryKey = '';

  for (const part of parts) {
    if (part === 'mod') {
      hasMod = true;
    } else if (part === 'ctrl' || part === 'control') {
      ctrl = true;
    } else if (part === 'meta' || part === 'cmd' || part === 'command') {
      meta = true;
    } else if (part === 'shift') {
      shift = true;
    } else if (part === 'alt' || part === 'option') {
      alt = true;
    } else {
      primaryKey = part;
    }
  }

  if (primaryKey.length === 0) {
    throw new Error(`Sidekick hotkey combo "${combo}" must specify a primary key.`);
  }

  if (hasMod) {
    if (detectApplePlatform()) {
      meta = true;
    } else {
      ctrl = true;
    }
  }

  return {
    key: primaryKey,
    ctrl,
    meta,
    shift,
    alt,
  };
}

function matchesPrimaryKey(event: KeyboardEvent, targetKey: string): boolean {
  const eventKey = event.key.toLowerCase();
  const eventCode = event.code.toLowerCase();

  if (targetKey === 'space') {
    return eventCode === 'space' || event.key === ' ';
  }
  if (targetKey === 'esc' || targetKey === 'escape') {
    return eventKey === 'escape' || eventCode === 'escape';
  }
  if (eventKey === targetKey || eventCode === targetKey) {
    return true;
  }
  if (targetKey.length === 1 && eventCode === `key${targetKey}`) {
    return true;
  }
  return false;
}

function matchesCombo(event: KeyboardEvent, parsed: ParsedCombo): boolean {
  return (
    event.ctrlKey === parsed.ctrl &&
    event.metaKey === parsed.meta &&
    event.shiftKey === parsed.shift &&
    event.altKey === parsed.alt &&
    matchesPrimaryKey(event, parsed.key)
  );
}

function isReleasedComboKey(event: KeyboardEvent, parsed: ParsedCombo): boolean {
  if (matchesPrimaryKey(event, parsed.key)) {
    return true;
  }
  const eventKey = event.key.toLowerCase();
  if (parsed.ctrl && eventKey === 'control') {
    return true;
  }
  if (parsed.meta && eventKey === 'meta') {
    return true;
  }
  if (parsed.shift && eventKey === 'shift') {
    return true;
  }
  if (parsed.alt && eventKey === 'alt') {
    return true;
  }
  return false;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (target === null || typeof Element === 'undefined' || !(target instanceof Element)) {
    return false;
  }
  if (EDITABLE_TAGS.has(target.tagName)) {
    return true;
  }
  const htmlEl = target as HTMLElement;
  if (htmlEl.isContentEditable) {
    return true;
  }
  const attr = target.getAttribute('contenteditable');
  return attr === '' || attr === 'true';
}

/**
 * Registers an SSR-safe keyboard shortcut supporting both toggle callbacks and hold-to-talk
 * (`{ onPress, onRelease }`), ignoring repeated `keydown` events and editable inputs by default.
 */
export function useSidekickHotkey(
  combo: string,
  handlerOrCallbacks: SidekickHotkeyHandlerOrCallbacks,
  options?: UseSidekickHotkeyOptions,
): () => void {
  const parsed = parseHotkeyCombo(combo);
  const target =
    options?.target !== undefined ? options.target : typeof window !== 'undefined' ? window : null;

  if (target === null) {
    return () => {};
  }

  const allowInInputs = options?.allowInInputs === true;
  const shouldPreventDefault = options?.preventDefault !== false;
  const isHoldMode = typeof handlerOrCallbacks !== 'function';
  let isPressed = false;

  function isEnabled(): boolean {
    return options?.enabled === undefined ? true : Boolean(toValue(options.enabled));
  }

  function onKeyDown(rawEvent: Event): void {
    const event = rawEvent as KeyboardEvent;
    if (!isEnabled() || event.repeat) {
      return;
    }
    if (!allowInInputs && isEditableTarget(event.target)) {
      return;
    }
    if (!matchesCombo(event, parsed)) {
      return;
    }

    if (shouldPreventDefault) {
      event.preventDefault();
    }

    if (!isHoldMode) {
      handlerOrCallbacks(event);
      return;
    }

    if (!isPressed) {
      isPressed = true;
      handlerOrCallbacks.onPress?.(event);
    }
  }

  function onKeyUp(rawEvent: Event): void {
    if (!isHoldMode || !isPressed) {
      return;
    }
    const event = rawEvent as KeyboardEvent;
    if (isReleasedComboKey(event, parsed)) {
      isPressed = false;
      handlerOrCallbacks.onRelease?.(event);
    }
  }

  function onBlur(rawEvent: Event): void {
    if (!isHoldMode || !isPressed) {
      return;
    }
    isPressed = false;
    handlerOrCallbacks.onRelease?.(rawEvent as FocusEvent);
  }

  target.addEventListener('keydown', onKeyDown);
  if (isHoldMode) {
    target.addEventListener('keyup', onKeyUp);
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', onBlur);
    }
  }

  let disposed = false;
  function stop(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    isPressed = false;
    target?.removeEventListener('keydown', onKeyDown);
    if (isHoldMode) {
      target?.removeEventListener('keyup', onKeyUp);
      if (typeof window !== 'undefined') {
        window.removeEventListener('blur', onBlur);
      }
    }
  }

  if (getCurrentScope() !== undefined) {
    onScopeDispose(stop);
  }

  return stop;
}
