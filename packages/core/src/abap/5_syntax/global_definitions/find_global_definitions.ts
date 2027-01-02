import {IRegistry} from "../../../_iregistry";
import {InterfaceDefinition} from "../../types/interface_definition";
import {ClassDefinition} from "../../types/class_definition";
import {CurrentScope} from "../_current_scope";
import * as Structures from "../../3_structures/structures";
import {Interface} from "../../../objects/interface";
import {Class} from "../../../objects/class";
import {IProgress} from "../../../progress";
import {AuthorizationCheckField, DataElement, LockObject, Table, TableType, View} from "../../../objects";

const MAX_PASSES = 10;
/** depth of definitions built while building another definition */
const MAX_NESTING = 50;

// this makes sure to cache global interface and class definitions in the corresponding object,
// a definition is built before it is first read, so the definitions it reads are complete, except in a cycle
export class FindGlobalDefinitions {
  private readonly reg: IRegistry;
  /** not built yet in this run */
  private readonly unbuilt = new Set<Class | Interface>();
  /** being built, or built with a definition that was not complete */
  private readonly incomplete = new Set<Class | Interface>();
  private nesting = 0;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  public run(progress?: IProgress) {
    // the setDirty method in the objects clears the definitions
    const candidates: (Class | Interface)[] = [];
    for (const o of this.reg.getObjects()) {
      if ((o instanceof Interface || o instanceof Class) && o.getDefinition() === undefined) {
        candidates.push(o);
      } else if (o instanceof DataElement
          || o instanceof Table
          || o instanceof TableType
          || o instanceof View
          || o instanceof LockObject
          || o instanceof AuthorizationCheckField) {
        o.parseType(this.reg); // make sure the references are set after parsing finishes
      }
    }
    // make sure the sequence is always the same, disregarding the sequence they were added to the registry
    // this will hopefully make it easier to debug
    candidates.sort((a, b) => {return a.getName().localeCompare(b.getName());});
    candidates.forEach(o => this.unbuilt.add(o));

    progress?.set(candidates.length, "Global OO types");
    for (const o of candidates) {
      progress?.tickSync("Global OO types - " + o.getName());
      if (this.unbuilt.has(o)) {
        this.build(o);
      }
    }
    this.buildIncomplete(progress);
  }

/////////////////////////////

  private build(obj: Class | Interface) {
    this.unbuilt.delete(obj);
    this.incomplete.add(obj);
    let complete = true as boolean;

    this.nesting++;
    this.update(obj, read => {
      if (this.unbuilt.has(read) && this.nesting < MAX_NESTING) {
        this.build(read);
      }
      if (this.unbuilt.has(read) || this.incomplete.has(read)) {
        complete = false;
      }
    });
    this.nesting--;

    this.incomplete.delete(obj);
    if (complete === false) {
      // added last, so the definitions it reads are before it in the set
      this.incomplete.add(obj);
    }
  }

  /** the definitions in a cycle, and those reading them, are built again until their types do not change */
  private buildIncomplete(progress?: IProgress) {
    let previous: string | undefined = undefined;
    for (let pass = 2; pass <= MAX_PASSES && this.incomplete.size > 0; pass++) {
      progress?.set(this.incomplete.size, "Global OO types, pass " + pass);
      const types: string[] = [];
      for (const o of this.incomplete) {
        progress?.tickSync("Global OO types(pass " + pass + ") - " + o.getName());
        this.update(o);
        types.push(this.typesToText(o));
      }

      const current = types.join("\n");
      if (current === previous) {
        break;
      }
      previous = current;
    }
  }

  private typesToText(obj: Class | Interface): string {
    const def = obj.getDefinition();
    if (def === undefined) {
      return "";
    }
    const parameters = [
      ...Array.from(def.getMethodDefinitions().getAll()).flatMap(m => m.getParameters().getAll()),
      ...(def.getEvents() || []).flatMap(e => e.getParameters()),
    ];
    return [
      ...def.getTypeDefinitions().getAll().map(t => t.type),
      ...def.getAttributes().getAll(),
      ...def.getAttributes().getConstants(),
      ...parameters,
    ].map(t => t.getType().toText(0)).join("\n");
  }

  /** the definition is undefined if the file or the structure is missing, or the definition cannot be built */
  private update(obj: Interface | Class, beforeGlobalRead?: (obj: Class | Interface) => void) {
    const file = obj.getMainABAPFile();
    const struc = file?.getStructure();
    if (file === undefined || struc === undefined) {
      obj.setDefinition(undefined);
      return;
    }

    const input = {
      filename: file.getFilename(),
      scope: CurrentScope.buildDefault(this.reg, obj, beforeGlobalRead),
      issues: [],
      deferred: [],
    };

    if (obj instanceof Interface) {
      const found = struc.findFirstStructure(Structures.Interface);
      obj.setDefinition(this.undefinedIfThrown(() => found && new InterfaceDefinition(found, input)));
    } else {
      const found = struc.findFirstStructure(Structures.ClassDefinition);
      obj.setDefinition(this.undefinedIfThrown(() => found && new ClassDefinition(found, input)));
    }
  }

  private undefinedIfThrown<T>(callback: () => T): T | undefined {
    try {
      return callback();
    } catch {
      return undefined;
    }
  }
}
