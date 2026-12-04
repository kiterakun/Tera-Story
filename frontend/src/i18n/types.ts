/** Structural locale contract: every EN leaf keeps its value type in VI. */
export type DeepLocale<T> = T extends string
  ? string
  : T extends readonly string[]
    ? readonly string[]
    : {
        [K in keyof T]: DeepLocale<T[K]>;
      };

/** Relax only leaf literal values while checking namespace shape recursively. */
export type LocaleShape<T> = T extends string
  ? string
  : T extends readonly string[]
    ? readonly string[]
    : {
        [K in keyof T]: LocaleShape<T[K]>;
      };
