import {IObject} from "./objects/_iobject";
import {IDDICReferences, IObjectAndToken} from "./_iddic_references";

export class DDICReferences implements IDDICReferences {
  private readonly nameTypeIndex: { [name: string]: { [type: string]: IObjectAndToken[] } } = {};
  private readonly filenameIndex: { [filename: string]: { [line: number]: IObjectAndToken[] } } = {};
  /** like nameTypeIndex, but the lookups by type and name that found nothing while building the object */
  private readonly unresolvedNameTypeIndex: { [name: string]: { [type: string]: {type: string, name: string}[] } } = {};
  /** reverse of unresolvedNameTypeIndex, name and type of a lookup that found nothing to the objects that made it */
  private readonly unresolvedUsersIndex: { [name: string]: { [type: string]: {type: string, name: string}[] } } = {};

  public setUsing(obj: IObject, using: readonly IObjectAndToken[],
                  unresolved: readonly {type: string, name: string}[] = []): void {
    this.clear(obj);
    for (const u of using) {
      this.addUsing(obj, u);
    }

    const user = {type: obj.getType(), name: obj.getName().toUpperCase()};
    for (const u of unresolved) {
      const lookup = {type: u.type, name: u.name.toUpperCase()};
      if (this.unresolvedNameTypeIndex[user.name]?.[user.type]?.some(l => l.type === lookup.type && l.name === lookup.name)) {
        continue;
      }
      DDICReferences.add(this.unresolvedNameTypeIndex, user.name, user.type, lookup);
      DDICReferences.add(this.unresolvedUsersIndex, lookup.name, lookup.type, user);
    }
  }

  /** the objects whose types were built with a lookup of obj's type and name that found nothing */
  public listUnresolvedUsers(obj: IObject): readonly {type: string, name: string}[] {
    return this.unresolvedUsersIndex[obj.getName().toUpperCase()]?.[obj.getType()] || [];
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

    this.removeUnresolved(name, type);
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

  /** entries are deleted, not emptied, nothing is kept for objects that are gone, the language server runs long */
  private removeUnresolved(name: string, type: string): void {
    for (const lookup of this.unresolvedNameTypeIndex[name]?.[type] || []) {
      const users = this.unresolvedUsersIndex[lookup.name][lookup.type].filter(u => u.type !== type || u.name !== name);
      DDICReferences.replace(this.unresolvedUsersIndex, lookup.name, lookup.type, users);
    }
    DDICReferences.replace(this.unresolvedNameTypeIndex, name, type, []);
  }

  private static add<T>(index: { [name: string]: { [type: string]: T[] } }, name: string, type: string, value: T): void {
    if (index[name] === undefined) {
      index[name] = {};
    }
    if (index[name][type] === undefined) {
      index[name][type] = [];
    }
    index[name][type].push(value);
  }

  private static replace<T>(index: { [name: string]: { [type: string]: T[] } }, name: string, type: string, values: T[]): void {
    if (values.length > 0) {
      index[name][type] = values;
      return;
    }
    delete index[name]?.[type];
    if (index[name] !== undefined && Object.keys(index[name]).length === 0) {
      delete index[name];
    }
  }

}