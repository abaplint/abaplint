import {IObject} from "./objects/_iobject";

/** what resolved DDIC types are built from, owned by the registry */
export interface IDDICTypeContext {
  /** the type of owner was built with a lookup of the object type and name, found or not: adding, changing or removing
   * such an object sets owner dirty, and the objects built from owner */
  addLookup(owner: IObject, type: string, name: string): void;
}
