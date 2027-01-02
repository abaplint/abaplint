import {DDIC, ILookupResult} from "../ddic";

/** looks up each table, view or CDS entity once, a lookup that finds nothing visits all data definitions.
 *
 * Nothing is refreshed, so create it for a single operation, during which the registry does not change */
export class SourceLookup {
  private readonly ddic: DDIC;
  private readonly results: Map<string, ILookupResult> = new Map();

  public constructor(ddic: DDIC) {
    this.ddic = ddic;
  }

  public find(name: string): ILookupResult {
    let result = this.results.get(name);
    if (result === undefined) {
      result = this.ddic.lookupTableOrView(name);
      this.results.set(name, result);
    }
    return result;
  }
}
