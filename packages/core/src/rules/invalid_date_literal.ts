import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {ABAPFile} from "../abap/abap_file";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ExpressionNode} from "../abap/nodes";
import {TypedIdentifier} from "../abap/types/_typed_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {DateType} from "../abap/types/basic";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {nodeChainType, typedIdentifierAt} from "./_type_lookup";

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
        const type = statement.get();
        if (type instanceof Statements.Data || type instanceof Statements.Constant) {
          const name = statement.findDirectExpression(Expressions.DataDefinition)?.findDirectExpression(Expressions.DefinitionName)
            ?? statement.findDirectExpression(Expressions.DefinitionName);
          const value = statement.findFirstExpression(Expressions.Value);
          if (name === undefined || value === undefined) {
            continue;
          }
          const token = name.getFirstToken();
          const found = syntax.spaghetti.lookupPosition(token.getStart(), file.getFilename())?.findVariable(token.getStr());
          if (found === undefined || found.getStart().equals(token.getStart()) === false) {
            continue;
          }
          issues.push(...this.check(file, value, found.getType()));
        } else if (type instanceof Statements.Move) {
          const targets = statement.findDirectExpressions(Expressions.Target);
          const source = statement.findDirectExpression(Expressions.Source);
          if (targets.length !== 1 || source === undefined) {
            continue;
          }
          issues.push(...this.check(file, source, nodeChainType(targets[0], syntax.spaghetti, file)));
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

  /** the type CONV converts to: the inferred or the named type */
  private convType(file: ABAPFile, typeNode: ExpressionNode, spaghetti: ISpaghettiScope): AbstractType | undefined {
    const token = typeNode.getFirstToken();
    const scope = spaghetti.lookupPosition(token.getStart(), file.getFilename());
    if (token.getStr() === "#") {
      return typedIdentifierAt(scope, token.getStart(), [ReferenceType.InferredType])?.getType();
    }
    const name = typeNode.concatTokens();
    const found = scope?.findType(name);
    if (found instanceof TypedIdentifier) {
      return found.getType();
    } else if (found === undefined && name.toUpperCase() === "D") {
      return new DateType();
    }
    return undefined;
  }

  private check(file: ABAPFile, node: ExpressionNode, type: AbstractType | undefined): Issue[] {
    if (!(type instanceof DateType)) {
      return [];
    }
    const value = this.literal(node);
    if (value === undefined || /^\d{8}$/.test(value) === false || this.isValidDate(value)) {
      return [];
    }
    const message = `"${value}" is no valid date (yyyymmdd)`;
    const token = node.findDirectExpression(Expressions.Constant)?.getFirstToken() ?? node.getFirstToken();
    return [Issue.atToken(file, token, message, this.getMetadata().key, this.conf.severity)];
  }

  /** the content of a character literal that is the whole node, undefined for anything else */
  private literal(node: ExpressionNode): string | undefined {
    // VALUE literal of DATA and CONSTANTS has the keyword in front
    const expected = node.get() instanceof Expressions.Value ? 2 : 1;
    if (node.getChildren().length !== expected) {
      return undefined;
    }
    const constant = node.findDirectExpression(Expressions.Constant);
    const strings = constant?.findDirectExpression(Expressions.ConstantString);
    if (constant === undefined || constant.getChildren().length !== 1
        || strings === undefined || strings.getChildren().length !== 1) {
      return undefined;
    }
    const str = strings.getFirstToken().getStr();
    const quote = str.charAt(0);
    if (quote !== "'" && quote !== "`") {
      return undefined;
    }
    return str.slice(1, -1).split(quote + quote).join(quote);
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
