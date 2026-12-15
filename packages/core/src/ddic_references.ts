import {IObject} from "./objects/_iobject";
import {IDDICReferences, IObjectAndToken} from "./_iddic_references";

export class DDICReferences implements IDDICReferences {
  private readonly nameTypeIndex: { [name: string]: { [type: string]: IObjectAndToken[] } } = {};
  private readonly filenameIndex: { [filename: string]: { [line: number]: IObjectAndToken[] } } = {};
  /** lookup that found nothing -> its users, both keyed by type and name */
  private readonly unresolvedIndex = new Map<string, Map<string, {type: string, name: string}>>();
  /** user -> its lookups that found nothing, both keyed by type and name */
  private readonly unresolvedByUser = new Map<string, readonly string[]>();

  public setUsing(obj: IObject, using: readonly IObjectAndToken[],
                  unresolved: readonly {type: string, name: string}[] = []): void {
    this.clear(obj);
    for (const u of using) {
      this.addUsing(obj, u);
    }
    if (unresolved.length === 0) {
      return;
    }
    const user = {type: obj.getType(), name: obj.getName().toUpperCase()};
    const userKey = DDICReferences.key(user.type, user.name);
    const keys = [...new Set(unresolved.map(u => DDICReferences.key(u.type, u.name)))];
    this.unresolvedByUser.set(userKey, keys);
    for (const key of keys) {
      let users = this.unresolvedIndex.get(key);
      if (users === undefined) {
        users = new Map();
        this.unresolvedIndex.set(key, users);
      }
      users.set(userKey, user);
    }
  }

  /** the objects whose types were built with a lookup of obj's type and name that found nothing */
  public listUnresolvedUsers(obj: IObject): readonly {type: string, name: string}[] {
    const users = this.unresolvedIndex.get(DDICReferences.key(obj.getType(), obj.getName()));
    return users === undefined ? [] : [...users.values()];
  }

  public addUsing(obj: IObject, using: IObjectAndToken | undefined) {
    if (using === undefined) {
      return;
    }

    // add to name and type index
    const newName = obj.getName().toUpperCase();
    const newType = obj.getType();
    if (this.nameTypeIndex[newName] === undefined) {
      this.nameTypeIndex[newName] = {};
    }
    if (this.nameTypeIndex[newName][newType] === undefined) {
      this.nameTypeIndex[newName][newType] = [];
    }
    this.nameTypeIndex[newName][newType].push(using);

    // add to filename index
    if (using.filename && using.token) {
      if (this.filenameIndex[using.filename] === undefined) {
        this.filenameIndex[using.filename] = {};
      }
      if (this.filenameIndex[using.filename][using.token.getRow()] === undefined) {
        this.filenameIndex[using.filename][using.token.getRow()] = [];
      }
      this.filenameIndex[using.filename][using.token.getRow()].push(using);
    }
  }

  public clear(obj: IObject) {
    // remove from filenameIndex first
    for (const u of this.listUsing(obj)) {
      if (u.filename && u.token) {
        const found = this.filenameIndex[u.filename]?.[u.token.getRow()];
        if (found) {
          found.pop(); // TODODOD, this assumes there is max one reference on each line
        }
      }
    }

    // remove from name + type index
    const name = obj.getName().toUpperCase();
    const type = obj.getType();
    if (this.nameTypeIndex[name]?.[type]) {
      this.nameTypeIndex[name][type] = [];
    }

    this.removeUnresolved(DDICReferences.key(type, name));
  }

  public listByFilename(filename: string, line: number): IObjectAndToken[] {
    return this.filenameIndex[filename]?.[line] || [];
  }

  public listUsing(obj: IObject): readonly IObjectAndToken[] {
    const newName = obj.getName().toUpperCase();
    const newType = obj.getType();

    const found = this.nameTypeIndex[newName]?.[newType];
    if (found !== undefined) {
      return found;
    } else {
      return [];
    }
  }

  public listWhereUsed(obj: IObject) {
    // todo, add reverse index, this is slow

    const ret = [];
    const searchName = obj.getName().toUpperCase();
    const searchType = obj.getType();

    for (const name in this.nameTypeIndex) {
      for (const type in this.nameTypeIndex[name]) {
        for (const f of this.nameTypeIndex[name][type]) {
          if (f.object && f.object.getType() === searchType && f.object.getName() === searchName) {
            ret.push({type, name, token: f.token, filename: f.filename});
          }
        }
      }
    }

    return ret;
  }

  private removeUnresolved(userKey: string): void {
    for (const unresolved of this.unresolvedByUser.get(userKey) ?? []) {
      const users = this.unresolvedIndex.get(unresolved);
      users?.delete(userKey);
      if (users?.size === 0) {
        this.unresolvedIndex.delete(unresolved);
      }
    }
    this.unresolvedByUser.delete(userKey);
  }

  private static key(type: string, name: string): string {
    return type + " " + name.toUpperCase();
  }

}