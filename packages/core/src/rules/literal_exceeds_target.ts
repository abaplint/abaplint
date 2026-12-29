import * as Expressions from "../abap/2_statements/expressions";
import {ABAPFile} from "../abap/abap_file";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ExpressionNode} from "../abap/nodes";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {CharacterType, DateType, IntegerType, NumericType, StructureType, TableType, TimeType} from "../abap/types/basic";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {assignedValue, constructorType, ILiteral, literalToken, literalValue} from "./_literal";
import {nodeChainType, operandChain} from "./_type_lookup";

const INTEGER_RANGES: {[bytes: number]: [number, number, string]} = {
  1: [0, 255, "int1"],
  2: [-32768, 32767, "int2"],
  4: [-2147483648, 2147483647, "i"],
};

export class LiteralExceedsTargetConf extends BasicRuleConfig {
  /** Also report a variable of type c or n assigned to a shorter target of the same type, the value is truncated */
  public variables: boolean = false;
}

export class LiteralExceedsTarget implements IRule {
  private reg: IRegistry;
  private conf = new LiteralExceedsTargetConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "literal_exceeds_target",
      title: "Literal exceeds its target",
      shortDescription: `Reports a literal that does not fit the type of the data object it is assigned to`,
      extendedInformation: `The extended program check reports a literal that is not a value of its target type, eg.
"'*' is not an admissible value for type N(10)". The program activates, and at runtime the value is cut,
converted to something else or raises CX_SY_CONVERSION_OVERFLOW.

Checked: a character literal, '...' or \`...\`, or an integer literal, in
* DATA, CONSTANTS and STATICS ... TYPE ... VALUE literal
* target = literal
* VALUE #( comp = literal ) and VALUE type( comp = literal ), for a structure and for the rows of a table

Reported:
* a character literal longer than a target of type c or n, trailing blanks not counted
* a character literal with another character than a digit or a blank, for a target of type n
* a number out of range for a target of type i, int2 or int1, also when written as a character literal
* a character literal that is not eight characters long for a target of type d, or six for type t, the empty
literal included

With the option variables, also reported: a variable, a component or a field symbol of type c or n, as a
whole, in target = source and VALUE ( comp = source ), longer than a target of the same type c or n. The value is
cut, the extended program check says "Truncate in Conversion to ABAP Type C". c into n and n into c are converted,
not only cut, and are left out, as are offsets and lengths, generic, variable length and void types.

Not reported: targets of type string, xstring, p, f, decfloat and generic types, values from variables,
constants or expressions unless the option variables is set, and comparisons.`,
      tags: [RuleTag.Syntax],
      badExample: `DATA lv_flag TYPE c LENGTH 1.
lv_flag = 'XX'.
DATA lv_count TYPE n LENGTH 10 VALUE '*'.`,
      goodExample: `DATA lv_flag TYPE c LENGTH 1.
lv_flag = 'X'.
DATA lv_count TYPE n LENGTH 10 VALUE '0'.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: LiteralExceedsTargetConf) {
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
        const assigned = assignedValue(statement, file, syntax.spaghetti, true);
        if (assigned !== undefined) {
          issues.push(...this.check(file, assigned.node, assigned.type, syntax.spaghetti));
        }

        for (const source of statement.findAllExpressionsRecursive(Expressions.Source)) {
          if (source.getFirstToken().getStr().toUpperCase() === "VALUE") {
            issues.push(...this.checkValue(file, source, syntax.spaghetti));
          }
        }
      }
    }

    return issues;
  }

////////////////

  private checkValue(file: ABAPFile, source: ExpressionNode, spaghetti: ISpaghettiScope): Issue[] {
    const typeNode = source.findDirectExpression(Expressions.TypeNameOrInfer);
    const body = source.findDirectExpression(Expressions.ValueBody);
    if (typeNode === undefined || body === undefined || body.findDirectExpression(Expressions.ValueBase) !== undefined) {
      return [];
    }
    const type = constructorType(file, typeNode, spaghetti);

    const issues: Issue[] = [];
    if (type instanceof StructureType) {
      for (const assignment of body.findDirectExpressions(Expressions.FieldAssignment)) {
        issues.push(...this.checkAssignment(file, assignment, type, spaghetti));
      }
    } else if (type instanceof TableType && type.getRowType() instanceof StructureType) {
      const row = type.getRowType() as StructureType;
      for (const child of body.getChildren()) {
        if (!(child instanceof ExpressionNode)) {
          continue;
        } else if (child.get() instanceof Expressions.FieldAssignment) {
          issues.push(...this.checkAssignment(file, child, row, spaghetti));
        } else if (child.get() instanceof Expressions.ValueBodyLine) {
          for (const assignment of child.findDirectExpressions(Expressions.FieldAssignment)) {
            issues.push(...this.checkAssignment(file, assignment, row, spaghetti));
          }
        }
      }
    }
    return issues;
  }

  private checkAssignment(file: ABAPFile, assignment: ExpressionNode, structure: StructureType,
                          spaghetti: ISpaghettiScope): Issue[] {
    const name = assignment.findDirectExpression(Expressions.FieldSub);
    const source = assignment.findDirectExpression(Expressions.Source);
    // a component chain like comp-sub is left out
    if (name === undefined || source === undefined || name.getChildren().length !== 1) {
      return [];
    }
    return this.check(file, source, structure.getComponentByName(name.concatTokens()), spaghetti);
  }

  private check(file: ABAPFile, node: ExpressionNode, type: AbstractType | undefined, spaghetti: ISpaghettiScope): Issue[] {
    if (type === undefined) {
      return [];
    }
    const literal = literalValue(node);
    if (literal === undefined) {
      return this.conf.variables === true ? this.checkVariable(file, node, type, spaghetti) : [];
    }
    const message = this.problem(literal, type);
    if (message === undefined) {
      return [];
    }
    return [Issue.atToken(file, literalToken(node), message, this.getMetadata().key, this.conf.severity)];
  }

  /** a variable of type c or n, as a whole, longer than a target of the same type */
  private checkVariable(file: ABAPFile, node: ExpressionNode, type: AbstractType, spaghetti: ISpaghettiScope): Issue[] {
    if (!(node.get() instanceof Expressions.Source)) {
      return [];
    }
    const chain = operandChain(node);
    if (chain === undefined) {
      return [];
    }
    const source = nodeChainType(chain, spaghetti, file);
    let message: string | undefined = undefined;
    if (type instanceof CharacterType && source instanceof CharacterType && source.getLength() > type.getLength()) {
      message = `${chain.concatTokens()} of type c LENGTH ${source.getLength()} is truncated to c LENGTH ${type.getLength()}`;
    } else if (type instanceof NumericType && source instanceof NumericType && source.getLength() > type.getLength()) {
      message = `${chain.concatTokens()} of type n LENGTH ${source.getLength()} is truncated to n LENGTH ${type.getLength()}`;
    }
    if (message === undefined) {
      return [];
    }
    return [Issue.atToken(file, node.getFirstToken(), message, this.getMetadata().key, this.conf.severity)];
  }

  /** the finding for a literal and a target type, undefined if the literal fits */
  private problem(literal: ILiteral, type: AbstractType): string | undefined {
    const value = literal.value;
    if (type instanceof CharacterType) {
      const length = value.replace(/ +$/, "").length;
      if (literal.integer === false && length > type.getLength()) {
        return `"${value}" has ${length} characters, longer than c LENGTH ${type.getLength()}`;
      }
    } else if (type instanceof NumericType) {
      if (literal.integer === true) {
        return undefined;
      } else if (/^[\d ]*$/.test(value) === false) {
        return `"${value}" is no value of n LENGTH ${type.getLength()}, only digits are admissible`;
      }
      const digits = value.replace(/ /g, "").replace(/^0+/, "").length;
      if (digits > type.getLength()) {
        return `"${value}" has ${digits} digits, longer than n LENGTH ${type.getLength()}`;
      }
    } else if (type instanceof IntegerType) {
      const text = value.trim();
      if (/^-?\d+$/.test(text) === false) {
        return undefined;
      }
      const [min, max, name] = INTEGER_RANGES[type.getBytes()];
      const number = Number(text);
      if (number < min || number > max) {
        return `${text} is out of range for type ${name}, ${min} to ${max}`;
      }
    } else if (type instanceof DateType || type instanceof TimeType) {
      const expected = type instanceof DateType ? 8 : 6;
      const name = type instanceof DateType ? "d (yyyymmdd)" : "t (hhmmss)";
      if (literal.integer === false && value.length !== expected) {
        return `"${value}" is no value of type ${name}, it has ${value.length} characters instead of ${expected}`;
      }
    }
    return undefined;
  }

}
