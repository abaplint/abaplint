import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {IRegistry} from "../_iregistry";
import {ABAPFile} from "../abap/abap_file";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";

export class NoInheritanceConf extends BasicRuleConfig {
  /** Switches the rule on, nothing is reported if it is false */
  public enabled: boolean = false;
  /** Patterns for the names of superclasses that are allowed, eg. "^CX_" for exception classes, case insensitive.
   * Classes with these names may also be ABSTRACT and not FINAL */
  public allowedSuperClasses: string[] = [];
  /** Also report classes that are not FINAL */
  public requireFinal: boolean = false;
}

export class NoInheritance extends ABAPRule {
  private conf = new NoInheritanceConf();
  private allowed: RegExp[] = [];

  public getMetadata(): IRuleMetadata {
    return {
      key: "no_inheritance",
      title: "No inheritance",
      shortDescription: `Reports classes that inherit from other classes, use interfaces and composition instead`,
      extendedInformation: `A subclass depends on how its superclass works inside, and what a method does can only be told after reading
all classes above and below it. An interface says what callers can rely on, and shared code can be an object that the classes hold.
https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#prefer-composition-to-inheritance

The rule reports nothing until the option enabled is set.

Reported:
- INHERITING FROM, except for the superclasses in allowedSuperClasses. Exception classes need an entry there, for example "^CX_",
and so do frameworks that are used by inheriting from their classes, for example "^CL_ABAP_BEHAVIOR_"
- ABSTRACT classes, they are of no use without a subclass
- classes that are not FINAL, if requireFinal is set

Not reported: interfaces, also those that include other interfaces, and classes that are both ABSTRACT and FINAL, as these
cannot have subclasses.`,
      tags: [RuleTag.SingleFile, RuleTag.Styleguide],
      badExample: `CLASS lcl_read DEFINITION INHERITING FROM lcl_statement.
  PUBLIC SECTION.
    METHODS lower REDEFINITION.
ENDCLASS.`,
      goodExample: `CLASS lcl_read DEFINITION FINAL.
  PUBLIC SECTION.
    INTERFACES lif_statement.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: NoInheritanceConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    super.initialize(reg);
    this.allowed = (this.conf.allowedSuperClasses ?? []).map(p => new RegExp(p, "i"));
    return this;
  }

  public runParsed(file: ABAPFile): readonly Issue[] {
    if (this.conf.enabled !== true) {
      return [];
    }

    const issues: Issue[] = [];
    for (const statement of file.getStatements()) {
      if (!(statement.get() instanceof Statements.ClassDefinition)) {
        continue;
      }

      const superToken = statement.findDirectExpression(Expressions.SuperClassName)?.getFirstToken();
      if (superToken !== undefined && this.isAllowed(superToken.getStr()) === false) {
        const message = `Do not inherit from ${superToken.getStr()}, use interfaces and composition`;
        issues.push(Issue.atToken(file, superToken, message, this.getMetadata().key, this.conf.severity));
      }

      const nameToken = statement.findDirectExpression(Expressions.ClassName)?.getFirstToken();
      const isFinal = statement.findDirectExpression(Expressions.ClassFinal) !== undefined;
      if (nameToken === undefined || isFinal === true || this.isAllowed(nameToken.getStr())) {
        continue;
      }
      if (statement.findDirectTokenByText("ABSTRACT") !== undefined) {
        const message = `Class ${nameToken.getStr()} is ABSTRACT and needs a subclass, use an interface`;
        issues.push(Issue.atToken(file, nameToken, message, this.getMetadata().key, this.conf.severity));
      } else if (this.conf.requireFinal === true) {
        const message = `Class ${nameToken.getStr()} must be FINAL`;
        issues.push(Issue.atToken(file, nameToken, message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  private isAllowed(name: string): boolean {
    return this.allowed.some(p => p.test(name));
  }

}
