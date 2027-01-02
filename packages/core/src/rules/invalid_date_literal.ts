import * as Expressions from "../abap/2_statements/expressions";
import {ABAPFile} from "../abap/abap_file";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ExpressionNode} from "../abap/nodes";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {DateType} from "../abap/types/basic";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {assignedValue, constructorType, literalToken, literalValue} from "./_literal";

export class InvalidDateLiteralConf extends BasicRuleConfig {
}

export class InvalidDateLiteral implements IRule {
  private reg: IRegistry;
  private conf = new InvalidDateLiteralConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "invalid_date_literal",
      title: "Invalid date literal",
      shortDescription: `Reports a literal of eight digits that is no valid date, where it becomes a value of type d`,
      extendedInformation: `The extended program check validates a literal that is converted to type d, and reports
a month or a day that does not exist, eg. "The value 20240230 does not match type D".

Checked: a character literal of exactly eight digits, '...' or \`...\`, in
* CONV d( literal ), also with a type of type d, or # inferred as type d
* DATA ... TYPE d VALUE literal and CONSTANTS ... TYPE d VALUE literal
* target = literal, where the target is of type d

The literal must be a date yyyymmdd: a month from 01 to 12 and a day that exists in that month, leap years
included. 00000000, the initial value, is valid.

Not reported: literals of another length or with other characters, targets of other types, values from
variables, constants or expressions.`,
      tags: [RuleTag.Syntax],
      badExample: `DATA(lv_date) = CONV d( '20240230' ).
DATA lv_other TYPE d VALUE '20241301'.`,
      goodExample: `DATA(lv_date) = CONV d( '20240229' ).
DATA lv_other TYPE d VALUE '20241231'.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: InvalidDateLiteralConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject)) {
      return [];
    }

    const syntax = new SyntaxLogic(this.reg, obj).run();
    if (syntax.issues.length > 0) {
      return [];
    }

    const issues: Issue[] = [];
    for (const file of obj.getABAPFiles()) {
      for (const statement of file.getStatements()) {
        const assigned = assignedValue(statement, file, syntax.spaghetti, false);
        if (assigned !== undefined) {
          issues.push(...this.check(file, assigned.node, assigned.type));
        }

        for (const source of statement.findAllExpressionsRecursive(Expressions.Source)) {
          if (source.getFirstToken().getStr().toUpperCase() !== "CONV") {
            continue;
          }
          const typeNode = source.findDirectExpression(Expressions.TypeNameOrInfer);
          const inner = source.findDirectExpression(Expressions.ConvBody)?.findDirectExpression(Expressions.Source);
          if (typeNode === undefined || inner === undefined) {
            continue;
          }
          issues.push(...this.check(file, inner, this.convType(file, typeNode, syntax.spaghetti)));
        }
      }
    }

    return issues;
  }

////////////////

  /** the type CONV converts to: the inferred or the named type, the built-in d included */
  private convType(file: ABAPFile, typeNode: ExpressionNode, spaghetti: ISpaghettiScope): AbstractType | undefined {
    return constructorType(file, typeNode, spaghetti)
      ?? (typeNode.concatTokens().toUpperCase() === "D" ? new DateType() : undefined);
  }

  private check(file: ABAPFile, node: ExpressionNode, type: AbstractType | undefined): Issue[] {
    if (!(type instanceof DateType)) {
      return [];
    }
    const literal = literalValue(node);
    if (literal === undefined || literal.integer === true || /^\d{8}$/.test(literal.value) === false
        || this.isValidDate(literal.value)) {
      return [];
    }
    const message = `"${literal.value}" is no valid date (yyyymmdd)`;
    return [Issue.atToken(file, literalToken(node), message, this.getMetadata().key, this.conf.severity)];
  }

  private isValidDate(value: string): boolean {
    if (value === "00000000") {
      return true;
    }
    const year = parseInt(value.substring(0, 4), 10);
    const month = parseInt(value.substring(4, 6), 10);
    const day = parseInt(value.substring(6, 8), 10);
    if (month < 1 || month > 12 || day < 1) {
      return false;
    }
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day <= days[month - 1];
  }

}
