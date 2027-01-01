import type { Linter, Rule } from 'eslint';

export type Found = { name: string; message: string };
export declare const COLORS: Record<string, string>;
export declare const CHART_COLORS: Record<string, string>;
export declare const COMPONENTS: Record<string, string>;
export declare const TEXT_SIZES: Record<string, string>;
export declare const WEIGHTS: Record<string, string>;
export declare const RAMPS: string[];
export declare const RADII: string[];
export declare const SHADOWS: string[];
export declare const TRACKING: string[];
export declare const RAMP_MESSAGE: string;
export declare const REMOVE: string;
export declare function scanString(text: string): (Found & { index: number })[];
export declare function scanCss(css: string): (Found & { line: number })[];
export declare const noOldNames: Rule.RuleModule;
export declare const RULE: string;
export declare const oldNamesConfig: Linter.Config;
