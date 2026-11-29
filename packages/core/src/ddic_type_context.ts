import {IDDICTypeContext} from "./_iddic_type_context";
import {DDIC_TYPE_REFERENCED} from "./_ddic_object_types";
import {IObject} from "./objects/_iobject";
import {IRegistry} from "./_iregistry";
import {findingLookups} from "./ddic";

const TYPE_REFERENCED = new Set<string>(DDIC_TYPE_REFERENCED);

export class DDICTypeContext implements IDDICTypeContext {
  private readonly reg: IRegistry;
  /** a lookup, "TYPE NAME", to the objects whose types were built with it, as "TYPE NAME" */
  private readonly owners = new Map<string, Set<string>>();
  /** an object, "TYPE NAME", to the lookups its type was built with */
  private readonly lookups = new Map<string, Set<string>>();

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public addLookup(owner: IObject, type: string, name: string): void {
    const lookup = key(type, name);
    const ownerKey = key(owner.getType(), owner.getName());
    addTo(this.owners, lookup, ownerKey);
    addTo(this.lookups, ownerKey, lookup);
  }

  /** apply: adds, changes or removes the object in the registry. Afterwards the objects built with a lookup that
   * finds the object, before or after the change, are set dirty, and the objects built from them; the next parse
   * builds their types again. Of a class or an interface only its existence is used: added or removed, also a file */
  public change(obj: IObject, apply: () => void): void {
    const lookupsBefore = this.findingLookups(obj);
    const existed = this.exists(obj);
    const files = obj.getFiles().length;
    apply();
    const addedOrRemoved = this.exists(obj) !== existed || obj.getFiles().length !== files;
    if (TYPE_REFERENCED.has(obj.getType()) && addedOrRemoved === false) {
      return;
    }
    this.forget(key(obj.getType(), obj.getName()));
    this.setOwnersDirty([...lookupsBefore, ...this.findingLookups(obj)]);
  }

  /** the owners of the lookups, and the owners of the lookups finding those */
  private setOwnersDirty(todo: string[]): void {
    while (todo.length > 0) {
      for (const ownerKey of [...this.owners.get(todo.pop()!) ?? []]) {
        this.forget(ownerKey);
        const [type, name] = ownerKey.split(" ");
        const owner = this.reg.getObject(type, name);
        if (owner) {
          // read before setDirty, which drops the parsed source
          todo.push(...this.findingLookups(owner));
          owner.setDirty();
        }
      }
    }
  }

  private exists(obj: IObject): boolean {
    return this.reg.getObject(obj.getType(), obj.getName()) === obj;
  }

  private findingLookups(obj: IObject): string[] {
    return findingLookups(obj).map(lookup => key(lookup.type, lookup.name));
  }

  /** its type is built again, with new lookups */
  private forget(ownerKey: string): void {
    for (const lookup of this.lookups.get(ownerKey) ?? []) {
      removeFrom(this.owners, lookup, ownerKey);
    }
    this.lookups.delete(ownerKey);
  }
}

function key(type: string, name: string): string {
  return type + " " + name.toUpperCase();
}

function addTo(map: Map<string, Set<string>>, key: string, value: string): void {
  let values = map.get(key);
  if (values === undefined) {
    values = new Set();
    map.set(key, values);
  }
  values.add(value);
}

function removeFrom(map: Map<string, Set<string>>, key: string, value: string): void {
  const values = map.get(key);
  values?.delete(value);
  if (values?.size === 0) {
    map.delete(key);
  }
}
