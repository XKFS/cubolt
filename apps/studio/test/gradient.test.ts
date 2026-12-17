import { describe, expect, it } from 'vitest';
import {
  angleFromPrelude,
  anglePrelude,
  applyGradientToBackground,
  defaultPrelude,
  directionFromPrelude,
  formatGradient,
  normalizePrelude,
  parseBackgroundGradient,
  radialPositionFromPrelude,
} from '../src/editor/gradient';

describe('gradient parsing', () => {
  it('reads the type, direction and stops of a linear gradient', () => {
    const parsed = parseBackgroundGradient(
      'linear-gradient(to right, #ffffff 0%, rgb(0 0 0 / 50%) 100%)',
    );

    expect(parsed).toMatchObject({
      type: 'linear',
      prelude: 'to right',
      index: 0,
    });
    expect(parsed?.stops).toEqual([
      { color: '#ffffff', position: 0 },
      { color: 'rgb(0 0 0 / 50%)', position: 100 },
    ]);
  });

  it('reads an angle and keeps colours with spaces together', () => {
    const parsed = parseBackgroundGradient(
      'linear-gradient(45deg, rgba(255, 0, 0, 0.5) 10%, hsl(200 50% 50%) 80%)',
    );

    expect(parsed?.prelude).toBe('45deg');
    expect(parsed?.stops).toEqual([
      { color: 'rgba(255, 0, 0, 0.5)', position: 10 },
      { color: 'hsl(200 50% 50%)', position: 80 },
    ]);
  });

  it('distributes implicit stop positions', () => {
    const parsed = parseBackgroundGradient('radial-gradient(circle at center, #fff, #000)');

    expect(parsed?.type).toBe('radial');
    expect(parsed?.prelude).toBe('circle at center');
    expect(parsed?.stops).toEqual([
      { color: '#fff', position: 0 },
      { color: '#000', position: 100 },
    ]);
  });

  it('finds a gradient among other background layers', () => {
    const parsed = parseBackgroundGradient(
      'url("hero.png"), linear-gradient(90deg, #ff6a00, #006afe)',
    );

    expect(parsed?.index).toBe(1);
    expect(parsed?.prelude).toBe('90deg');
  });

  it('ignores values without a gradient', () => {
    expect(parseBackgroundGradient('url("hero.png")')).toBeNull();
    expect(parseBackgroundGradient('none')).toBeNull();
    expect(parseBackgroundGradient('linear-gradient()')).toBeNull();
  });

  it('understands vendor prefixed and repeating gradients', () => {
    const prefixed = parseBackgroundGradient(
      '-webkit-linear-gradient(left, #fff 0%, #000 100%)',
    );
    expect(prefixed?.type).toBe('linear');
    expect(prefixed?.prelude).toBe('left');

    const repeating = parseBackgroundGradient(
      'repeating-radial-gradient(circle at center, red 0%, blue 10%)',
    );
    expect(repeating?.type).toBe('repeating-radial');
    expect(repeating?.stops).toHaveLength(2);
  });

  it('distributes positions around explicit stops', () => {
    const parsed = parseBackgroundGradient(
      'linear-gradient(90deg, red, white 25%, blue)',
    );

    expect(parsed?.stops).toEqual([
      { color: 'red', position: 0 },
      { color: 'white', position: 25 },
      { color: 'blue', position: 100 },
    ]);
  });
});

describe('gradient serialisation', () => {
  it('round-trips a gradient without adding other layers', () => {
    const value = 'linear-gradient(90deg, #ff6a00 0%, #006afe 100%)';
    const parsed = parseBackgroundGradient(value);

    expect(parsed).not.toBeNull();
    expect(formatGradient(parsed!)).toBe(value);
  });

  it('replaces the gradient in place and keeps image layers', () => {
    const gradient = {
      type: 'radial' as const,
      prelude: 'circle at center',
      stops: [
        { color: '#fff', position: 0 },
        { color: '#000', position: 100 },
      ],
    };

    expect(
      applyGradientToBackground('url("hero.png"), linear-gradient(90deg, red, blue)', gradient),
    ).toBe('url("hero.png"), radial-gradient(circle at center, #fff 0%, #000 100%)');
  });

  it('puts a new gradient on top and preserves the image below it', () => {
    const gradient = {
      type: 'linear' as const,
      prelude: 'to bottom',
      stops: [
        { color: '#fff', position: 0 },
        { color: '#000', position: 100 },
      ],
    };

    expect(applyGradientToBackground('url("hero.png")', gradient)).toBe(
      'linear-gradient(to bottom, #fff 0%, #000 100%), url("hero.png")',
    );
  });

  it('removes only gradient layers', () => {
    expect(
      applyGradientToBackground(
        'linear-gradient(90deg, red, blue), url("hero.png"), none',
        null,
      ),
    ).toBe('url("hero.png")');
  });
});

describe('gradient directions', () => {
  it('maps keyword directions to angles', () => {
    expect(angleFromPrelude('to right')).toBe(90);
    expect(angleFromPrelude('to bottom right')).toBe(135);
    expect(angleFromPrelude('0.5turn')).toBe(180);
    expect(angleFromPrelude('1.5708rad')).toBeCloseTo(90, 3);
  });

  it('matches the nearest supported direction chip', () => {
    expect(directionFromPrelude('to top')).toBe('top');
    expect(directionFromPrelude('270deg')).toBe('left');
    expect(directionFromPrelude('37deg')).toBeNull();
  });

  it('normalises the angle field value', () => {
    expect(anglePrelude('90deg')).toBe('90deg');
    expect(anglePrelude('450')).toBe('360deg');
    expect(anglePrelude('')).toBe('to bottom');
  });

  it('reads radial positions', () => {
    expect(radialPositionFromPrelude('circle at top left')).toBe('top-left');
    expect(radialPositionFromPrelude('ellipse at center')).toBe('center');
    expect(radialPositionFromPrelude('circle at 50% 50%')).toBeNull();
  });

  it('has sensible defaults per gradient type', () => {
    expect(defaultPrelude('linear')).toBe('to bottom');
    expect(defaultPrelude('repeating-linear')).toBe('to bottom');
    expect(defaultPrelude('radial')).toBe('circle at center');
    expect(defaultPrelude('repeating-radial')).toBe('circle at center');
  });

  it('keeps a prelude only when it fits the new type', () => {
    expect(normalizePrelude('radial', '45deg')).toBe('circle at center');
    expect(normalizePrelude('radial', 'ellipse at top')).toBe('ellipse at top');
    expect(normalizePrelude('linear', 'circle at center')).toBe('to bottom');
    expect(normalizePrelude('linear', 'to left')).toBe('to left');
  });
});
