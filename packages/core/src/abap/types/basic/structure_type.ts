import {AbstractType} from "./_abstract_type";

/** One INCLUDE TYPE or INCLUDE STRUCTURE statement, or one .INCLUDE or append of a dictionary structure,
 * each of them is a separate object */
export interface IStructureInclude {
  /** the name of the included type or structure, as written */
  readonly name: string;
  /** the included structure, with the names of the components before a suffix is added, and without the
   * name of the group */
  readonly type: StructureType;
  /** true for an append of a dictionary structure */
  readonly append?: boolean;
}

export interface IStructureComponent {
  name: string;
  type: AbstractType;
  asInclude?: boolean;
  suffix?: string;
  /** the includes the component comes from, outermost first; the components of one include are aligned
   * like a substructure. The name of a group, asInclude, has the include it stands for as the last one */
  includes?: readonly IStructureInclude[];
}

export class StructureType extends AbstractType {
  private readonly indexed: {[index: string]: AbstractType};
  private readonly components: IStructureComponent[];

  public constructor(components: IStructureComponent[], qualifiedName?: string, ddicName?: string, description?: string) {
    super({
      qualifiedName: qualifiedName,
      ddicName: ddicName,
      description: description,
    });
    if (components.length === 0) {
      throw new Error("Structure does not contain any components");
    }

    this.indexed = {};
    for (const c of components) {
      if (c.name === "") {
        continue; // unnamed field, eg. "DATA: BEGIN OF str, (10), END OF str."
      }
      const upper = c.name.toUpperCase();
      if (this.indexed[upper] !== undefined) {
        throw new Error("Structure, duplicate field name \"" + upper + "\", " + qualifiedName);
      }
      this.indexed[upper] = c.type;
    }
    this.components = components;
  }

  public getComponents(): readonly IStructureComponent[] {
    return this.components;
  }

  public getComponentByName(name: string): AbstractType | undefined {
    return this.indexed[name.toUpperCase()];
  }

  public toText(level: number) {
    const compo: string[] = [];
    for (const c of this.components) {
      compo.push(c.name + " TYPE " + c.type.toText(level + 1));
    }
    const spaces = "  ".repeat(level);
    return "Structure\n" + spaces + "* " + compo.join("\n" + spaces + "* ");
  }

  public isGeneric() {
    return false;
  }

  public toABAP(): string {
    const ret = this.getQualifiedName();
    if (ret) {
      return ret;
    }
    return "StructureTypetoABAPtodo";
  }

  public containsVoid() {
    return this.getComponents().some(c => { return c.type.containsVoid(); });
  }

  public containsUnknown() {
    return this.getComponents().some(c => { return c.type.containsUnknown(); });
  }

  public toCDS() {
    return "abap.TODO_STRUCTURE";
  }
}