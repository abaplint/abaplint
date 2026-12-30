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
import {MethodDefinition} from "../abap/types/method_definition";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {VirtualPosition} from "../virtual_position";
import {EditHelper} from "../edit_helper";

export class SelfReferenceConf extends BasicRuleConfig {
  /** Report instance attributes of the own object that are used without "me->" */
  public attributes: boolean = false;
  /** Report instance methods of the own object that are called without "me->" */
  public methods: boolean = false;
}

interface ITokenContext {
  token: AbstractToken;
  previous: string | undefined;
}

export class SelfReference implements IRule {
  private reg: IRegistry;
  private conf = new SelfReferenceConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "self_reference",
      title: "Require self reference me->",
      shortDescription: `Reports instance attributes and instance methods of the own object that are used without "me->"`,
      extendedInformation: `With "me->" a reader sees at once whether a name is a local variable or belongs to the object, and a local variable
or parameter that is added later cannot hide an attribute.

Both options are off by default, so the rule reports nothing until at least one of them is switched on. Clean ABAP recommends
to omit "me->", see
https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#omit-the-self-reference-me-when-calling-an-instance-attribute-or-method
The rule prefix_is_current_class reports the "me->" of method calls, switch off its option omitMeInstanceCalls if methods is used.

Not reported: static components, constants, names hidden by a local variable or parameter, calls via "super->",
the event name in RAISE EVENT, LIKE in declarations, and code in macros.`,
      tags: [RuleTag.Quickfix],
      badExample: `METHOD add.
  count = count + i_value.
  notify( ).
ENDMETHOD.`,
      goodExample: `METHOD add.
  me->count = me->count + i_value.
  me->notify( ).
ENDMETHOD.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: SelfReferenceConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject) || (!this.conf.attributes && !this.conf.methods)) {
      return [];
    }

    const files = new Map<string, ABAPFile>();
    for (const file of obj.getABAPFiles()) {
      files.set(file.getFilename(), file);
    }

    // a name can be referenced more than once, eg. when it is both read and written
    const found = new Map<string, Map<string, IReference>>();
    this.collect(new SyntaxLogic(this.reg, obj).run().spaghetti.getTop(), false, found);

    const issues: Issue[] = [];
    for (const [filename, references] of found) {
      const file = files.get(filename);
      if (file === undefined) {
        continue;
      }
      for (const context of this.listTokens(file)) {
        const reference = references.get(this.positionKey(context.token));
        if (reference !== undefined && context.previous !== "->" && context.previous !== "=>") {
          issues.push(this.buildIssue(file, context.token, reference));
        }
      }
    }
    return issues;
  }

////////////////////////////////////////

  private collect(node: ISpaghettiScopeNode, insideMethod: boolean, found: Map<string, Map<string, IReference>>) {
    const inside = insideMethod || node.getIdentifier().stype === ScopeType.Method;
    if (inside === true) {
      for (const reference of node.getData().references) {
        if (this.isInstanceComponent(reference) === false) {
          continue;
        }
        const filename = reference.position.getFilename();
        let perFile = found.get(filename);
        if (perFile === undefined) {
          perFile = new Map<string, IReference>();
          found.set(filename, perFile);
        }
        perFile.set(this.positionKey(reference.position.getToken()), reference);
      }
    }
    for (const child of node.getChildren()) {
      this.collect(child, inside, found);
    }
  }

  private isInstanceComponent(reference: IReference): boolean {
    if (reference.extra?.implicit === true || reference.position.getStart() instanceof VirtualPosition) {
      return false;
    }
    const resolved = reference.resolved;
    if (reference.referenceType === ReferenceType.MethodReference) {
      return this.conf.methods === true && resolved instanceof MethodDefinition && resolved.isStatic() === false;
    } else if (reference.referenceType === ReferenceType.DataReadReference
        || reference.referenceType === ReferenceType.DataWriteReference) {
      return this.conf.attributes === true
        && resolved instanceof ClassAttribute
        && resolved.getMeta().includes(IdentifierMeta.Static) === false;
    }
    return false;
  }

  private listTokens(file: ABAPFile): ITokenContext[] {
    const ret: ITokenContext[] = [];
    let previous: string | undefined = undefined;
    for (const token of file.getTokens()) {
      ret.push({token, previous});
      previous = token.getStr();
    }
    return ret;
  }

  private positionKey(token: AbstractToken): string {
    return token.getRow() + "," + token.getCol();
  }

  private buildIssue(file: ABAPFile, token: AbstractToken, reference: IReference): Issue {
    // the "!" escapes a name, it is not possible behind "me->"
    const name = token.getStr().replace(/^!/, "");
    const kind = reference.referenceType === ReferenceType.MethodReference ? "method" : "attribute";
    const message = `Use "me->" for the instance ${kind} "${name}"`;
    const fix = EditHelper.replaceToken(file, token, "me->" + name);
    return Issue.atToken(file, token, message, this.getMetadata().key, this.conf.severity, fix);
  }

}
