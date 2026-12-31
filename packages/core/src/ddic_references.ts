import {IObject} from "./objects/_iobject";
import {IDDICReferences, IObjectAndToken} from "./_iddic_references";

type WhereUsed = ReturnType<IDDICReferences["listWhereUsed"]>[number];

export class DDICReferences implements IDDICReferences {
  private readonly nameTypeIndex: { [name: string]: { [type: string]: IObjectAndToken[] } } = {};
  /** reverse of nameTypeIndex, name and type of a used object, to the references of each user */
  private readonly whereUsedIndex: { [name: string]: { [type: string]: { [user: string]: WhereUsed[] } } } = {};
  private readonly filenameIndex: { [filename: string]: { [line: number]: IObjectAndToken[] } } = {};
  /** upper case name that was not found, to the objects that looked it up, only for cache invalidation */
  private readonly unresolvedIndex: { [name: string]: {type: string, name: string}[] } = {};

  public setUsing(obj: IObject, using: readonly IObjectAndToken[], unresolved: readonly string[] = []): void {
    this.clear(obj);
    for (const u of using) {
      this.addUsing(obj, u);
    }

    for (const name of unresolved) {
      const users = this.unresolvedIndex[name.toUpperCase()] ??= [];
      if (users.some(u => u.type === obj.getType() && u.name === obj.getName()) === false) {
        users.push({type: obj.getType(), name: obj.getName()});
      }
    }
  }

  /** returns and forgets the users of the name, if it is still not found they are added when built again */
  public takeUnresolvedUsers(name: string): readonly {type: string, name: string}[] {
    const users = this.unresolvedIndex[name.toUpperCase()] || [];
    delete this.unresolvedIndex[name.toUpperCase()];
    return users;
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

    // add to where-used index
    if (using.object) {
      const types = this.whereUsedIndex[using.object.getName()] ??= {};
      const users = types[using.object.getType()] ??= {};
      const references = users[newType + " " + newName] ??= [];
      references.push({type: newType, name: newName, token: using.token, filename: using.filename});
    }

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
    const name = obj.getName().toUpperCase();
    const type = obj.getType();

    // remove from filenameIndex and whereUsedIndex first
    for (const u of this.listUsing(obj)) {
      if (u.object) {
        delete this.whereUsedIndex[u.object.getName()]?.[u.object.getType()]?.[type + " " + name];
      }
      if (u.filename && u.token) {
        const found = this.filenameIndex[u.filename]?.[u.token.getRow()];
        if (found) {
          found.pop(); // TODODOD, this assumes there is max one reference on each line
        }
      }
    }

    // remove from name + type index
    if (this.nameTypeIndex[name]?.[type]) {
      this.nameTypeIndex[name][type] = [];
    }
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
    return Object.values(this.whereUsedIndex[obj.getName().toUpperCase()]?.[obj.getType()] || {}).flat();
  }

}