// Types for the CJS removal-on-request list (person_suppression.js), so the ingest scripts
// can import it type-safely. Same arrangement as person_redirect.d.ts.

export interface SuppressionEntry {
  id?: string;
  receivedOn?: string;
  basis?: string;
  registerGuidSha256?: string[];
  slugSha256?: string[];
}

export interface Suppression {
  isSuppressedFiling: (xmlFileOrUrl: string | null | undefined) => boolean;
  isSuppressedSlug: (slug: string | null | undefined) => boolean;
  suppressedSlugHashes: () => string[];
  suppressedGuidHashes: () => string[];
}

export declare const isSuppressedFiling: Suppression["isSuppressedFiling"];
export declare const isSuppressedSlug: Suppression["isSuppressedSlug"];
export declare const suppressedSlugHashes: Suppression["suppressedSlugHashes"];
export declare const suppressedGuidHashes: Suppression["suppressedGuidHashes"];
export declare const makeSuppression: (list: SuppressionEntry[]) => Suppression;
export declare const sha256: (s: string) => string;

declare const _default: Suppression & {
  makeSuppression: typeof makeSuppression;
  sha256: typeof sha256;
};
export default _default;
