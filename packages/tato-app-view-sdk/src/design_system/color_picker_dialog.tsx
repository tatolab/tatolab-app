import { useEffect, useId, useState } from "react";
import { HexAlphaColorPicker, HexColorPicker } from "react-colorful";
import { ActionButton } from "./action_button";
import { FormDialog, FormDialogFooter } from "./form_dialog";
import { TextField } from "./text_field";
import type { ControlDataAttributes } from "./support/control_data_attributes";

/** Whether `typed` is a color as `#rrggbb` writes it, the one shape the picker reads and answers. */
export function isAHexColor(typed: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(typed);
}

/** Whether `typed` is a color as `#rrggbb` or, with its alpha, `#rrggbbaa` writes it, the shapes the picker reads and answers when it sets alpha. */
export function isAHexColorWithAlpha(typed: string): boolean {
  return /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(typed);
}

/**
 * Picking a color of one's own over the window: a saturation and hue area, its alpha too when it sets alpha, its hex
 * value to type, and colors used recently to choose again. Each color picked before Use is told as it moves, so the
 * caller can show it live; Use answers the last one.
 */
export function ColorPickerDialog({
  isOpen,
  onOpenChange,
  title,
  startingColor,
  recentColors,
  onColorPicked,
  onColorMoved,
  withAlpha = false,
  ...controlDataAttributes
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  /** The `#rrggbb`, or with alpha also `#rrggbbaa`, the picker opens on. */
  startingColor: string;
  /** Each a `#rrggbb`, shown as a swatch that picks it. */
  recentColors: readonly string[];
  onColorPicked: (color: string) => void;
  /** Called with each color picked while the picker is open, by a drag, a recent swatch or a hex value typed, in lower case. */
  onColorMoved?: (color: string) => void;
  /** Whether it sets alpha too: an alpha strip under the area, and a hex value of `#rrggbbaa` where alpha is not full. */
  withAlpha?: boolean;
} & ControlDataAttributes) {
  const [pickedColor, setPickedColor] = useState(startingColor);
  const [typedColor, setTypedColor] = useState(startingColor);
  // The color area tells a color it was handed as one picked in it when another is handed to it before it drew the
  // first, so each color from outside of it begins a new area.
  const [colorsFromOutsideTheArea, setColorsFromOutsideTheArea] = useState(0);
  const hexFieldId = useId();
  useEffect(() => {
    if (!isOpen) return;
    setPickedColor(startingColor);
    setTypedColor(startingColor);
    setColorsFromOutsideTheArea((colors) => colors + 1);
  }, [isOpen, startingColor]);
  const isAColorItReads = withAlpha ? isAHexColorWithAlpha : isAHexColor;
  const moveTo = (color: string) => {
    setPickedColor(color);
    onColorMoved?.(color.toLowerCase());
  };
  const pickInTheArea = (color: string) => {
    moveTo(color);
    setTypedColor(color);
  };
  const pickOutsideTheArea = (color: string) => {
    moveTo(color);
    setColorsFromOutsideTheArea((colors) => colors + 1);
  };
  const ColorArea = withAlpha ? HexAlphaColorPicker : HexColorPicker;
  const useThePickedColor = () => {
    onColorPicked(pickedColor.toLowerCase());
    onOpenChange(false);
  };
  return (
    <FormDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={title}
      description="Type a hex value, or drag to pick a color."
      footer={
        <FormDialogFooter>
          <span className="flex-1" />
          <ActionButton onPressed={() => onOpenChange(false)} data-color-picker-action="cancel">
            Cancel
          </ActionButton>
          <ActionButton appearance="primary" onPressed={useThePickedColor} data-color-picker-action="use">
            Use color
          </ActionButton>
        </FormDialogFooter>
      }
      {...controlDataAttributes}
    >
      <div className="color-picker flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="color-picker-picked-swatch" style={{ backgroundColor: pickedColor }} aria-hidden />
          <label htmlFor={hexFieldId} className="text-fg-2">
            Hex
          </label>
          <TextField
            id={hexFieldId}
            label="Hex color"
            text={typedColor}
            isMachineWord
            isRefused={!isAColorItReads(typedColor)}
            onTextChanged={(typed) => {
              setTypedColor(typed);
              if (isAColorItReads(typed)) pickOutsideTheArea(typed);
            }}
            data-color-picker-hex=""
          />
          {recentColors.length > 0 && (
            <span className="ml-auto flex shrink-0 items-center gap-1.5" aria-label="Recent colors" role="group">
              <span className="text-xs text-fg-3">Recent</span>
              {recentColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="color-picker-recent-swatch"
                  style={{ backgroundColor: color }}
                  aria-label={color.toUpperCase()}
                  title={color.toUpperCase()}
                  onClick={() => {
                    pickOutsideTheArea(color);
                    setTypedColor(color);
                  }}
                  data-color-picker-recent={color}
                />
              ))}
            </span>
          )}
        </div>
        <ColorArea key={colorsFromOutsideTheArea} color={pickedColor} onChange={pickInTheArea} style={{ width: "100%", height: "clamp(96px, calc(100vh - 17rem), 160px)" }} />
      </div>
    </FormDialog>
  );
}
