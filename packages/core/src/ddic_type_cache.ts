import {AbstractType} from "./abap/types/basic/_abstract_type";
import {IObject} from "./objects/_iobject";

/** what the DDIC lookups of the last type built found, see DDIC.isResolved() and DDIC.isVoided() */
export interface IDDICLookupState {
  isResolved(): boolean;
  isVoided(): boolean;
}

/** the type of a DDIC object, built with DDIC lookups.
 *  A type with a lookup that found nothing in the error namespace is not cached, it is built again on the next read,
 *  so an object added later is found. Changed and removed objects clear the caches of their users via the where-used list,
 *  and an added object outside the error namespace clears the voided caches, see Registry */
export class DDICTypeCache implements IDDICLookupState {
  private type: AbstractType | undefined = undefined;
  private resolved = true;
  private voided = false;

  public get(): AbstractType | undefined {
    return this.type;
  }

  /** keeps the lookup state of the build, and the type if cache is true and all lookups were resolved */
  public set(type: AbstractType, lookups: IDDICLookupState, cache = true): AbstractType {
    this.resolved = lookups.isResolved();
    this.voided = lookups.isVoided();
    this.type = cache && this.resolved ? type : undefined;
    return type;
  }

  public clear(): void {
    this.type = undefined;
    this.resolved = true;
    this.voided = false;
  }

  /** false if the last type built had a lookup finding nothing in the error namespace */
  public isResolved(): boolean {
    return this.resolved;
  }

  /** true if the last type built had a lookup finding nothing outside the error namespace */
  public isVoided(): boolean {
    return this.voided;
  }
}

export interface IDDICTypeCacheOwner {
  getDDICTypeCache(): DDICTypeCache;
}

export function getDDICTypeCache(obj: IObject | undefined): DDICTypeCache | undefined {
  const owner = obj as Partial<IDDICTypeCacheOwner> | undefined;
  return typeof owner?.getDDICTypeCache === "function" ? owner.getDDICTypeCache() : undefined;
}
