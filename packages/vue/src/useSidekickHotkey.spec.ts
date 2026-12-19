import { render } from '@testing-library/vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { useSidekickHotkey } from './useSidekickHotkey.js';

describe('useSidekickHotkey', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('handles Mod+K toggle shortcuts cleanly and adapts Mod to platform', () => {
    vi.stubGlobal('navigator', { platform: 'Linux x86_64' });
    const onToggle = vi.fn();

    const Probe = defineComponent({
      setup() {
        useSidekickHotkey('Mod+K', onToggle);
        return () => h('div');
      },
    });

    const view = render(Probe);

    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true }),
    );
    expect(onToggle).toHaveBeenCalledTimes(1);

    // Repeat events are ignored
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, repeat: true, cancelable: true }),
    );
    expect(onToggle).toHaveBeenCalledTimes(1);

    // Extra modifier does not match
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, shiftKey: true, cancelable: true }),
    );
    expect(onToggle).toHaveBeenCalledTimes(1);

    view.unmount();

    // After unmount listener is removed
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('maps Mod to metaKey on Apple platforms', () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel' });
    const onToggle = vi.fn();

    const stop = useSidekickHotkey('Mod+K', onToggle);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    expect(onToggle).not.toHaveBeenCalled();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
    expect(onToggle).toHaveBeenCalledTimes(1);

    stop();
  });

  it('ignores editable elements unless allowInInputs is true', () => {
    const blockedHandler = vi.fn();
    const allowedHandler = vi.fn();

    const stopBlocked = useSidekickHotkey('Space', blockedHandler);
    const stopAllowed = useSidekickHotkey('Ctrl+Enter', allowedHandler, { allowInInputs: true });

    const input = document.createElement('input');
    document.body.appendChild(input);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    expect(blockedHandler).not.toHaveBeenCalled();

    const contentEditable = document.createElement('div');
    contentEditable.setAttribute('contenteditable', 'true');
    document.body.appendChild(contentEditable);

    contentEditable.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }),
    );
    expect(blockedHandler).not.toHaveBeenCalled();

    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
    );
    expect(allowedHandler).toHaveBeenCalledTimes(1);

    stopBlocked();
    stopAllowed();
    input.remove();
    contentEditable.remove();
  });

  it('supports hold-to-talk onPress / onRelease across keyup and window blur', () => {
    const onPress = vi.fn();
    const onRelease = vi.fn();

    const stop = useSidekickHotkey('Space', { onPress, onRelease });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', repeat: true }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onRelease).not.toHaveBeenCalled();

    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space' }));
    expect(onRelease).toHaveBeenCalledTimes(1);

    // Press again and trigger window blur
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }));
    expect(onPress).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new FocusEvent('blur'));
    expect(onRelease).toHaveBeenCalledTimes(2);

    stop();
  });

  it('respects reactive enabled option and degrades safely during SSR', () => {
    const enabled = ref(false);
    const handler = vi.fn();
    const stop = useSidekickHotkey('Escape', handler, { enabled });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(handler).not.toHaveBeenCalled();

    enabled.value = true;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(handler).toHaveBeenCalledTimes(1);
    stop();

    vi.stubGlobal('window', undefined);
    const ssrStop = useSidekickHotkey('Escape', handler, { target: null });
    expect(() => ssrStop()).not.toThrow();
  });

  it('supports Shift+Alt+P, Esc alias, modifier keyup release, preventDefault: false, and validates combos', () => {
    const onToggle = vi.fn();
    const stopToggle = useSidekickHotkey('Ctrl+Shift+Alt+P', onToggle, { preventDefault: false });

    const evt = new KeyboardEvent('keydown', {
      key: 'p',
      code: 'KeyP',
      ctrlKey: true,
      shiftKey: true,
      altKey: true,
      cancelable: true,
    });
    window.dispatchEvent(evt);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(evt.defaultPrevented).toBe(false);
    stopToggle();
    stopToggle();

    const onEsc = vi.fn();
    const stopEsc = useSidekickHotkey('Esc', onEsc);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onEsc).toHaveBeenCalledTimes(1);
    stopEsc();

    const onPress = vi.fn();
    const onRelease = vi.fn();
    const stopHold = useSidekickHotkey('Ctrl+Space', { onPress, onRelease });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', ctrlKey: true }));
    expect(onPress).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control', ctrlKey: false }));
    expect(onRelease).toHaveBeenCalledTimes(1);
    stopHold();

    expect(() => useSidekickHotkey('', onEsc)).toThrow();
    expect(() => useSidekickHotkey('Ctrl+Shift', onEsc)).toThrow();
  });
});
