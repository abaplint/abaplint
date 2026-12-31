import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {EditHelper} from "../edit_helper";
import {VirtualPosition} from "../virtual_position";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";

export class ChangingWithReferenceConf extends BasicRuleConfig {
  /** Report IMPORTING parameters passed by reference in methods with CHANGING parameters */
  public enabled: boolean = false;
}

export class ChangingWithReference extends ABAPRule {
  private conf = new ChangingWithReferenceConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "changing_with_reference",
      title: "IMPORTING by reference together with CHANGING",
      shortDescription: `Reports IMPORTING parameters passed by reference in methods that also have CHANGING parameters`,
      extendedInformation: `Nothing is reported unless "enabled" is set.

IMPORTING parameters are passed by reference by default. If the caller passes a part of the same variable to an IMPORTING and
to a CHANGING parameter, the input changes while the method runs. In the bad example, the method adds the bonus twice, but if
it is called with \`iv_bonus = ls_order-bonus\` and \`cs_order = ls_order\`, a bonus of 5 becomes 20 instead of 15.
With VALUE( ) the method works on a copy, no matter how the caller got to the data.

The price is the copy, which can matter for large structures and tables.

Only definitions are checked, in classes and interfaces. Redefinitions and implementations of interface methods are not
reported, as their parameters are defined elsewhere.

The rule slow_parameter_passing does not report methods with CHANGING parameters.`,
      tags: [RuleTag.SingleFile, RuleTag.Quickfix],
      badExample: `CLASS lcl_order DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_order,
             bonus TYPE i,
           END OF ty_order.
    CLASS-METHODS add_twice
      IMPORTING
        iv_bonus TYPE i
      CHANGING
        cs_order TYPE ty_order.
ENDCLASS.

CLASS lcl_order IMPLEMENTATION.
  METHOD add_twice.
    cs_order-bonus = cs_order-bonus + iv_bonus.
    cs_order-bonus = cs_order-bonus + iv_bonus.
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS lcl_order DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_order,
             bonus TYPE i,
           END OF ty_order.
    CLASS-METHODS add_twice
      IMPORTING
        VALUE(iv_bonus) TYPE i
      CHANGING
        cs_order TYPE ty_order.
ENDCLASS.

CLASS lcl_order IMPLEMENTATION.
  METHOD add_twice.
    cs_order-bonus = cs_order-bonus + iv_bonus.
    cs_order-bonus = cs_order-bonus + iv_bonus.
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ChangingWithReferenceConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): readonly Issue[] {
    const issues: Issue[] = [];
    if (this.conf.enabled !== true) {
      return issues;
    }

    for (const statement of file.getStatements()) {
      if (!(statement.get() instanceof Statements.MethodDef)
          || statement.getFirstToken().getStart() instanceof VirtualPosition
          || statement.findDirectExpression(Expressions.MethodDefChanging) === undefined) {
        continue;
      }

      // parameters with TYPE ANY STRUCTURE are not a MethodParam, VALUE( ) is not possible for these
      const importing = statement.findDirectExpression(Expressions.MethodDefImporting);
      for (const param of importing?.findAllExpressions(Expressions.MethodParam) || []) {
        const nameToken = param.findDirectExpression(Expressions.MethodParamName)?.getFirstToken();
        if (nameToken === undefined) {
          continue;
        }

        const first = param.getFirstToken();
        const keyword = first === nameToken ? "" : first.getStr().toUpperCase().replace("!", "");
        if (keyword === "VALUE") {
          continue;
        }

        // the escape character is not allowed inside of VALUE( )
        const name = nameToken.getStr().replace("!", "");
        // name, or REFERENCE(name)
        const end = keyword === "REFERENCE" ? param.getTokens()[3].getEnd() : nameToken.getEnd();
        const fix = EditHelper.replaceRange(file, first.getStart(), end, `VALUE(${name})`);
        const message = `Pass ${name} by VALUE, as the method has CHANGING parameters`;
        issues.push(Issue.atToken(file, nameToken, message, this.getMetadata().key, this.conf.severity, fix));
      }
    }

    return issues;
  }

}
