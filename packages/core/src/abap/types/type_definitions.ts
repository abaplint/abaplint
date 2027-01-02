import {TypedIdentifier} from "./_typed_identifier";
import {ITypeDefinitions, TypeDefinitionsEntry} from "./_type_definitions";

export class TypeDefinitions implements ITypeDefinitions {
  private readonly list: TypeDefinitionsEntry[];
  private readonly map: {[index: string]: TypeDefinitionsEntry} = {};

  public constructor(list: TypeDefinitionsEntry[]) {
    this.list = [];
    for (const t of list) {
      this.add(t);
    }
  }

  public add(entry: TypeDefinitionsEntry): void {
    this.list.push(entry);
// todo, can assumptions be made regarding the case of getName()?
    this.map[entry.type.getName().toUpperCase()] = entry;
  }

  public getAll(): TypeDefinitionsEntry[] {
    return this.list;
  }

  public getByName(name: string): TypedIdentifier | undefined {
    return this.map[name.toUpperCase()]?.type;
  }

}