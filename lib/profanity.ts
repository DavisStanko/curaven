// cuRaven: a live chat application.
// Copyright (C) 2026 Davis Stanko (https://davisstanko.com)
// License: GPL-3.0-only (see LICENSE.md).
import {
  RegExpMatcher,
  TextCensor,
  englishDataset,
  englishRecommendedTransformers,
} from "obscenity";

const matcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

const censor = new TextCensor().setStrategy((ctx) =>
  ctx.overlapsAtStart ? "" : "###",
);

/** Returns true if the given text contains profanity. */
export function containsProfanity(text: string): boolean {
  return matcher.hasMatch(text);
}

/** Replaces each matched profane word in the text with `###`. */
export function censorProfanity(text: string): string {
  const matches = matcher.getAllMatches(text, true);
  return censor.applyTo(text, matches);
}
