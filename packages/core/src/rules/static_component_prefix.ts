import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {ABAPObject} from "../objects/_abap_object";
import {ABAPFile} from "../abap/abap_file";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {IReference, ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {ClassAttribute} from "../abap/types/class_attribute";
import {ClassConstant} from "../abap/types/class_constant";
import {MethodDefinition} from "../abap/types/method_definition";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {VirtualPosition} from "../virtual_position";
import {EditHelper} from "../edit_helper";

export class StaticComponentPrefixConf extends BasicRuleConfig {
  /** Report static attributes of the own class that are used without the name of the class */
  public attributes: boolean = false;
  /** Report constants, including enumerated constants, of the own class that are used without the name of the class */
  public constants: boolean = false;
  /** Report static methods of the own class that are called without the name of the class */
  public methods: boolean = false;
  /** Report types of the own class that are used without the name of the class */
  public types: boolean = false;
}

type ComponentKind = "static attribute" | "constant" | "static method" | "type";

interface IFound {
  className: string;
  kind: ComponentKind;
}

/** the components found in a file, by the position of the name */
type FoundInFile = Map<string, IFound>;

export class StaticComponentPrefix implements IRule {
  private reg: IRegistry;
  private conf = new StaticComponentPrefixConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "static_component_prefix",
      title: "Require class name for static components",
      shortDescription: `Reports static attributes, constants, static methods and types used without "class_name=>" in the own class`,
      extendedInformation: `A static attribute is shared by all objects of the class, the name of the class makes that visible where it
is used. A local variable or parameter that is added later cannot hide the component either.

All options are off by default, so the rule reports nothing until at least one of them is switched on. It is the opposite of
the rule prefix_is_current_class, use only one of the two.

Attributes, constants and methods are checked in the implementation of methods, types also in the definition of the class.
"me->" in front of a static component is reported too. An inherited component takes the name of the own class, the name of
the class that declares it is also accepted.

Not reported: instance components, names hidden by a local declaration or parameter, calls via "super->", the event name in
RAISE EVENT, interfaces, and code in macros.`,
      tags: [RuleTag.Quickfix],
      badExample: `METHOD create.
  count = count + 1.
  me->count = max_count.
  check( ).
ENDMETHOD.`,
      goodExample: `METHOD create.
  lcl_node=>count = lcl_node=>count + 1.
  lcl_node=>count = lcl_node=>max_count.
  lcl_node=>check( ).
ENDMETHOD.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: StaticComponentPrefixConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject)
        || (!this.conf.attributes && !this.conf.constants && !this.conf.methods && !this.conf.types)) {
      return [];
    }

    // a name can be referenced more than once, eg. when it is both read and written
    const found = new Map<string, FoundInFile>();
    this.collect(new SyntaxLogic(this.reg, obj).run().spaghetti.getTop(), undefined, false, found);

    const issues: Issue[] = [];
    for (const file of obj.getABAPFiles()) {
      const inFile = found.get(file.getFilename());
      if (inFile !== undefined) {
        issues.push(...this.checkFile(file, inFile));
      }
    }
    return issues;
  }

////////////////////////////////////////

  private checkFile(file: ABAPFile, found: FoundInFile): Issue[] {
    const issues: Issue[] = [];
    const tokens = file.getTokens();
    for (let i = 0; i < tokens.length; i++) {
      const component = found.get(this.positionKey(tokens[i]));
      if (component === undefined) {
        continue;
      }
      const selector = tokens[i - 1]?.getStr();
      if (selector === "->" && tokens[i - 2]?.getStr().toUpperCase() === "ME") {
        issues.push(this.buildIssue(file, tokens[i - 2], tokens[i], component));
      } else if (selector !== "->" && selector !== "=>") {
        issues.push(this.buildIssue(file, tokens[i], tokens[i], component));
      }
    }
    return issues;
  }

  private collect(node: ISpaghettiScopeNode, className: string | undefined, insideMethod: boolean, found: Map<string, FoundInFile>) {
    const {stype, sname} = node.getIdentifier();
    if (stype === ScopeType.ClassDefinition || stype === ScopeType.ClassImplementation) {
      className = sname;
    } else if (stype === ScopeType.Method) {
      insideMethod = true;
    }

    if (className !== undefined) {
      for (const reference of node.getData().references) {
        if (reference.extra?.implicit === true || reference.position.getStart() instanceof VirtualPosition) {
          continue;
        }
        const kind = this.findKind(reference, node, insideMethod);
        if (kind === undefined) {
          continue;
        }
        const filename = reference.position.getFilename();
        let inFile = found.get(filename);
        if (inFile === undefined) {
          inFile = new Map();
          found.set(filename, inFile);
        }
        inFile.set(this.positionKey(reference.position.getToken()), {className, kind});
      }
    }

    for (const child of node.getChildren()) {
      this.collect(child, className, insideMethod, found);
    }
  }

  /** the kind of the static component, undefined if it is something else or not to be reported */
  private findKind(reference: IReference, node: ISpaghettiScopeNode, insideMethod: boolean): ComponentKind | undefined {
    const resolved = reference.resolved;
    switch (reference.referenceType) {
      case ReferenceType.MethodReference:
        return this.conf.methods === true && insideMethod && resolved instanceof MethodDefinition && resolved.isStatic()
          ? "static method" : undefined;
      case ReferenceType.DataReadReference:
      case ReferenceType.DataWriteReference:
      case ReferenceType.TypeReference: // LIKE refers to attributes and constants
        if (resolved instanceof ClassConstant) {
          return this.conf.constants === true && insideMethod ? "constant" : undefined;
        } else if (resolved instanceof ClassAttribute) {
          return this.conf.attributes === true && insideMethod && resolved.getMeta().includes(IdentifierMeta.Static)
            ? "static attribute" : undefined;
        }
        return this.conf.types === true
          && reference.referenceType === ReferenceType.TypeReference
          && this.isTypeOfClass(reference, node) ? "type" : undefined;
      default:
        return undefined;
    }
  }

  /** the scope that declares the type is the one of the class, and not the program or the method */
  private isTypeOfClass(reference: IReference, node: ISpaghettiScopeNode): boolean {
    const name = this.withoutEscape(reference.position.getName()).toUpperCase();
    let search: ISpaghettiScopeNode | undefined = node;
    while (search !== undefined) {
      const type = search.getData().types[name];
      if (type !== undefined) {
        const stype = search.getIdentifier().stype;
        return type === reference.resolved
          && (stype === ScopeType.ClassDefinition || stype === ScopeType.ClassImplementation);
      }
      search = search.getParent();
    }
    return false;
  }

  private positionKey(token: AbstractToken): string {
    return token.getRow() + "," + token.getCol();
  }

  /** the "!" escapes a name, it is not possible behind "=>" */
  private withoutEscape(name: string): string {
    return name.replace(/^!/, "");
  }

  private buildIssue(file: ABAPFile, first: AbstractToken, last: AbstractToken, component: IFound): Issue {
    const name = this.withoutEscape(last.getStr());
    const prefix = component.className + "=>";
    const message = `Use "${prefix}" for the ${component.kind} "${name}"`;
    const fix = EditHelper.replaceRange(file, first.getStart(), last.getEnd(), prefix + name);
    return Issue.atRange(file, first.getStart(), last.getEnd(), message, this.getMetadata().key, this.conf.severity, fix);
  }

}
