import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {EditHelper, IEdit} from "../edit_helper";
import {VirtualPosition} from "../virtual_position";

export class PreferLengthAdditionConf extends BasicRuleConfig {
}

export class PreferLengthAddition extends ABAPRule {
  private conf = new PreferLengthAdditionConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "prefer_length_addition",
      title: "Prefer LENGTH addition",
      shortDescription: `Prefer the LENGTH addition over parenthesized length specifications in declarations`,
      extendedInformation: `Reports old-style parenthesized length specifications on DATA, CLASS-DATA,
CONSTANTS, STATICS, TYPES, and PARAMETERS declarations.

Instead of specifying the field length in parentheses after the name (e.g. DATA met(1) TYPE c.),
use the explicit LENGTH addition (e.g. DATA met TYPE c LENGTH 1.).`,
      tags: [RuleTag.SingleFile, RuleTag.Styleguide, RuleTag.Quickfix],
      badExample: `DATA met(1) TYPE c.
CONSTANTS lc_foo(4) TYPE n VALUE '0001'.
TYPES ty_bar(10) TYPE c.`,
      goodExample: `DATA met TYPE c LENGTH 1.
CONSTANTS lc_foo TYPE n LENGTH 4 VALUE '0001'.
TYPES ty_bar TYPE c LENGTH 10.`,
    };
  }

  public getConfig(): PreferLengthAdditionConf {
    return this.conf;
  }

  public setConfig(conf: PreferLengthAdditionConf): void {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];

    for (const statement of file.getStatements()) {
      const length = statement.findFirstExpression(Expressions.ConstantFieldLength);
      if (length === undefined) {
        continue;
      }

      const message = `Prefer LENGTH addition instead of "${length.concatTokens()}"`;
      const fix = this.buildFix(file, statement, length);
      issues.push(Issue.atRange(
        file,
        length.getFirstToken().getStart(),
        length.getLastToken().getEnd(),
        message,
        this.getMetadata().key,
        this.conf.severity,
        fix,
      ));
    }

    return issues;
  }

  private buildFix(file: ABAPFile, statement: StatementNode, length: ExpressionNode): IEdit | undefined {
    const lengthStart = length.getFirstToken().getStart();
    const lengthEnd = length.getLastToken().getEnd();
    if (lengthStart instanceof VirtualPosition || lengthEnd instanceof VirtualPosition) {
      return undefined;
    }

    const lengthChildren = length.getChildren();
    if (lengthChildren.length !== 3) {
      return undefined;
    }
    const lengthValue = lengthChildren[1].concatTokens();

    if (statement.findFirstExpression(Expressions.Length) !== undefined) {
      return undefined;
    }

    const sta = statement.get();
    if (sta instanceof Statements.Parameter) {
      if (statement.findDirectTokenByText("LENGTH") !== undefined
          || statement.findDirectTokenByText("LIKE") !== undefined) {
        return undefined;
      }
      if (statement.findDirectTokenByText("TYPE") !== undefined) {
        const typeName = statement.findDirectExpression(Expressions.TypeName);
        if (typeName === undefined
            || statement.findDirectExpression(Expressions.FieldOffset) !== undefined
            || statement.findDirectExpression(Expressions.FieldLength) !== undefined) {
          return undefined;
        }
        const insertEdit = EditHelper.insertAt(file, typeName.getLastToken().getEnd(), ` LENGTH ${lengthValue}`);
        const deleteEdit = EditHelper.deleteRange(file, lengthStart, lengthEnd);
        return EditHelper.merge(insertEdit, deleteEdit);
      }
      if (statement.findDirectTokenByText("DECIMALS") !== undefined) {
        return undefined;
      }
      return EditHelper.replaceRange(file, lengthStart, lengthEnd, ` TYPE c LENGTH ${lengthValue}`);
    }

    if (statement.findFirstExpression(Expressions.TypeTable) !== undefined
        || statement.findFirstExpression(Expressions.TypeStructure) !== undefined) {
      return undefined;
    }

    const typeExpr = statement.findFirstExpression(Expressions.Type);
    if (typeExpr !== undefined) {
      if (typeExpr.getFirstToken().getStr().toUpperCase() !== "TYPE"
          || typeExpr.findDirectTokenByText("REF") !== undefined
          || typeExpr.findDirectTokenByText("LINE") !== undefined) {
        return undefined;
      }
      const insertEdit = EditHelper.insertAt(file, typeExpr.getLastToken().getEnd(), ` LENGTH ${lengthValue}`);
      const deleteEdit = EditHelper.deleteRange(file, lengthStart, lengthEnd);
      return EditHelper.merge(insertEdit, deleteEdit);
    }

    if (statement.findFirstExpression(Expressions.Decimals) !== undefined
        || statement.findDirectTokenByText("TYPE") !== undefined) {
      return undefined;
    }

    return EditHelper.replaceRange(file, lengthStart, lengthEnd, ` TYPE c LENGTH ${lengthValue}`);
  }
}
