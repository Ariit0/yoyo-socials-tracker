import React, { useEffect, useId, useRef, useState } from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Icon from '../atoms/Icon';

export interface ThemePickerOption {
  id: string;
  name: string;
  /** A few of the theme's colours, shown as a preview beside its name. */
  swatches: string[];
}

export interface ThemePickerProps {
  themes: readonly ThemePickerOption[];
  /** The selected theme's id. */
  value: string;
  onChange: (id: string) => void;
}

/**
 * Theme menu for the header: a button (palette icon, current theme) that opens a styled list
 * of themes, each with a colour preview. Keyboard: arrows/Home/End move, Enter/Space choose,
 * Escape closes; a click outside closes too.
 */
const ThemePicker: React.FC<ThemePickerProps> = ({ themes, value, onChange }) => {
  const [open, setOpen] = useState(false);
  // Opened from the keyboard: move focus into the list. From a mouse, focus stays on the button
  // (no focus ring flashing round an option).
  const [focusOnOpen, setFocusOnOpen] = useState(false);
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = themes.find((t) => t.id === value) ?? themes[0];

  // On open: focus the selected theme (keyboard only), and close on a click anywhere outside.
  useEffect(() => {
    if (!open) return;
    if (focusOnOpen) {
      const selected = Math.max(0, themes.findIndex((t) => t.id === value));
      optionRefs.current[selected]?.focus();
    }
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('.theme-picker')) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, focusOnOpen, themes, value]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const choose = (id: string) => {
    onChange(id);
    close();
  };

  const onTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusOnOpen(true);
      setOpen(true);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const onOptionKeyDown = (e: React.KeyboardEvent, index: number) => {
    const last = themes.length - 1;
    const focusAt = (i: number) => optionRefs.current[i]?.focus();
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        focusAt(index === last ? 0 : index + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        focusAt(index === 0 ? last : index - 1);
        break;
      case 'Home':
        e.preventDefault();
        focusAt(0);
        break;
      case 'End':
        e.preventDefault();
        focusAt(last);
        break;
      case 'Escape':
        e.preventDefault();
        close();
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  return (
    <Box className="theme-picker">
      <Button
        ref={triggerRef}
        variant="secondary"
        className="theme-picker__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`Theme: ${current?.name ?? ''}`}
        onClick={(e) => {
          // detail is 0 when Enter/Space pressed the button, the click count for a pointer.
          setFocusOnOpen(e.detail === 0);
          setOpen((o) => !o);
        }}
        onKeyDown={onTriggerKeyDown}
      >
        <Icon name="palette" size={18} className="theme-picker__icon" />
        {current?.name}
        <Icon name="expand_more" size={18} className="theme-picker__chevron" />
      </Button>

      {open && (
        <Box id={listId} role="listbox" ariaLabel="Theme" className="theme-picker__menu">
          {themes.map((t, i) => {
            const selected = t.id === value;
            return (
              <Button
                key={t.id}
                ref={(el) => {
                  optionRefs.current[i] = el;
                }}
                variant="row"
                role="option"
                aria-selected={selected}
                className={`theme-picker__option${selected ? ' theme-picker__option--selected' : ''}`}
                onClick={() => choose(t.id)}
                onKeyDown={(e) => onOptionKeyDown(e, i)}
              >
                <Box className="theme-picker__swatches">
                  {t.swatches.map((c, j) => (
                    <Box key={j} className="theme-picker__swatch" style={{ background: c }}>
                      {null}
                    </Box>
                  ))}
                </Box>
                {t.name}
                {selected && <Icon name="check" size={18} className="theme-picker__check" />}
              </Button>
            );
          })}
        </Box>
      )}
    </Box>
  );
};

export default ThemePicker;
