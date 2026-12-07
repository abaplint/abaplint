import {BasicRuleConfig} from "./_basic_rule_config";
import {Issue} from "../issue";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {ABAPObject} from "../objects/_abap_object";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {IRuleMetadata, IRule} from "./_irule";
import {IReference, ReferenceType} from "../abap/5_syntax/_reference";
import {BuiltIn} from "../abap/5_syntax/_builtin";
import {ClassDefinition} from "../abap/types/class_definition";
import {InterfaceDefinition} from "../abap/types/interface_definition";

export class ForbiddenTypesConf extends BasicRuleConfig {
  /** List of forbidden global types, array of string regex, case in-sensitive.
   * Checked against the names of dictionary types, tables, classes and interfaces
   * @uniqueItems true
  */
  public check: string[] = [];
}

export class ForbiddenTypes implements IRule {
  private reg: IRegistry;
  private conf = new ForbiddenTypesConf();
  private checks: RegExp[] = [];

  public getMetadata(): IRuleMetadata {
    return {
      key: "forbidden_types",
      title: "Forbidden Types",
      shortDescription: `Avoid usage of specified global types, the counterpart of forbidden_statement for types.`,
      extendedInformation: `Reports references to dictionary types, database tables, classes and interfaces
with a name matching one of the configured regular expressions.

Unlike forbidden_void_type, the reference is reported no matter if the type is known or void,
ie. the result does not change when dependencies are added to the configuration.

Types declared locally or inside a class or interface, and local classes and interfaces, are not checked.

Example configuration: \`{"forbidden_types": {"check": ["^boolean$", "^char1$", "^cl_gui_"]}}\``,
      badExample: `DATA foo TYPE boolean.`,
      goodExample: `DATA foo TYPE abap_bool.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ForbiddenTypesConf): void {
    this.conf = conf;
    if (this.conf.check === undefined) {
      this.conf.check = [];
    }
    this.checks = this.conf.check.map(c => new RegExp(c, "i"));
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject) || this.checks.length === 0) {
      return [];
    }

    const found: {[position: string]: Issue} = {};

    // void, built-in, class, interface and database table references are part of the scope information
    const spaghetti = new SyntaxLogic(this.reg, obj).run().spaghetti;
    this.traverse(spaghetti.getTop(), found);

    // known dictionary types are not, these are registered as DDIC references
    for (const using of this.reg.getDDICReferences().listUsing(obj)) {
      if (using.token === undefined || using.filename === undefined) {
        continue;
      }
      const name = using.object?.getName() || using.token.getStr();
      if (this.isForbiddenName(name)) {
        const key = using.filename + ":" + using.token.getStart().getRow() + ":" + using.token.getStart().getCol();
        if (found[key] === undefined) {
          found[key] = Issue.atTokenFilename(using.filename, using.token, this.message(name), this.getMetadata().key, this.conf.severity);
        }
      }
    }

    return Object.values(found);
  }

///////////////

  private traverse(node: ISpaghettiScopeNode, found: {[position: string]: Issue}): void {
    if (node.getIdentifier().stype !== ScopeType.BuiltIn) {
      for (const r of node.getData().references) {
        const name = this.findName(r);
        if (name !== undefined && this.isForbiddenName(name)) {
          const start = r.position.getStart();
          const key = r.position.getFilename() + ":" + start.getRow() + ":" + start.getCol();
          if (found[key] === undefined) {
            found[key] = Issue.atIdentifier(r.position, this.message(name), this.getMetadata().key, this.conf.severity);
          }
        }
      }
    }

    for (const c of node.getChildren()) {
      this.traverse(c, found);
    }
  }

  /** returns the global name referenced, undefined if the reference is not to a global type */
  private findName(r: IReference): string | undefined {
    switch (r.referenceType) {
      case ReferenceType.ObjectOrientedReference:
        if ((r.resolved instanceof ClassDefinition || r.resolved instanceof InterfaceDefinition)
            && r.resolved.isGlobal() === false) {
          return undefined;
        }
        return r.extra?.ooName || r.resolved?.getName() || r.position.getName();
      case ReferenceType.ObjectOrientedVoidReference:
        return r.extra?.ooName;
      case ReferenceType.VoidType:
      case ReferenceType.TableReference:
      case ReferenceType.TableVoidReference:
        return r.position.getName();
      case ReferenceType.TypeReference:
        // types declared in programs, classes and interfaces are not global names
        return r.resolved?.getFilename() === BuiltIn.filename ? r.position.getName() : undefined;
      default:
        return undefined;
    }
  }

  private message(name: string): string {
    return "Forbidden type: " + name.toUpperCase();
  }

  private isForbiddenName(name: string | undefined): boolean {
    if (name === undefined) {
      return false;
    }

    return this.checks.some(reg => reg.test(name));
  }

}
