import { z } from 'zod';

export function limitedText(maximum: number, minimum = 0) {
  return z.string().refine((value) => {
    const length =
      typeof Intl.Segmenter === 'function'
        ? [
            ...new Intl.Segmenter(undefined, {
              granularity: 'grapheme',
            }).segment(value),
          ].length
        : Array.from(value.normalize('NFC')).length;
    return length >= minimum && length <= maximum;
  });
}
