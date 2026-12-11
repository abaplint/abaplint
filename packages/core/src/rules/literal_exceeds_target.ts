import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {ABAPFile} from "../abap/abap_file";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ExpressionNode} from "../abap/nodes";
import {TypedIdentifier} from "../abap/types/_typed_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {CharacterType, DateType, IntegerType, NumericType, StructureType, TableType, TimeType} from "../abap/types/basic";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {nodeChainType, typedIdentifierAt} from "./_type_lookup";

/** the content of a literal, and whether it was written as a number */
interface ILiteral {
  value: string;
  integer: boolean;
}

const INTEGER_RANGES: {[bytes: number]: [number, number, string]} = {
  1: [0, 255, "int1"],
  2: [-32768, 32767, "int2"],
  4: [-2147483648, 2147483647, "i"],
};

export class LiteralExceedsTargetConf extends BasicRuleConfig {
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

Not reported: targets of type string, xstring, p, f, decfloat and generic types, values from variables,
constants or expressions, and comparisons.`,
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
        const type = statement.get();
        if (type instanceof Statements.Data || type instanceof Statements.Constant || type instanceof Statements.Static) {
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
    const type = this.valueType(file, typeNode, spaghetti);

    const issues: Issue[] = [];
    if (type instanceof StructureType) {
      for (const assignment of body.findDirectExpressions(Expressions.FieldAssignment)) {
        issues.push(...this.checkAssignment(file, assignment, type));
      }
    } else if (type instanceof TableType && type.getRowType() instanceof StructureType) {
      const row = type.getRowType() as StructureType;
      for (const child of body.getChildren()) {
        if (!(child instanceof ExpressionNode)) {
          continue;
        } else if (child.get() instanceof Expressions.FieldAssignment) {
          issues.push(...this.checkAssignment(file, child, row));
        } else if (child.get() instanceof Expressions.ValueBodyLine) {
          for (const assignment of child.findDirectExpressions(Expressions.FieldAssignment)) {
            issues.push(...this.checkAssignment(file, assignment, row));
          }
        }
      }
    }
    return issues;
  }

  private checkAssignment(file: ABAPFile, assignment: ExpressionNode, structure: StructureType): Issue[] {
    const name = assignment.findDirectExpression(Expressions.FieldSub);
    const source = assignment.findDirectExpression(Expressions.Source);
    // a component chain like comp-sub is left out
    if (name === undefined || source === undefined || name.getChildren().length !== 1) {
      return [];
    }
    return this.check(file, source, structure.getComponentByName(name.concatTokens()));
  }

  /** the type a VALUE constructs: the inferred or the named type */
  private valueType(file: ABAPFile, typeNode: ExpressionNode, spaghetti: ISpaghettiScope): AbstractType | undefined {
    const token = typeNode.getFirstToken();
    const scope = spaghetti.lookupPosition(token.getStart(), file.getFilename());
    if (token.getStr() === "#") {
      return typedIdentifierAt(scope, token.getStart(), [ReferenceType.InferredType])?.getType();
    }
    const found = scope?.findType(typeNode.concatTokens());
    return found instanceof TypedIdentifier ? found.getType() : undefined;
  }

  private check(file: ABAPFile, node: ExpressionNode, type: AbstractType | undefined): Issue[] {
    if (type === undefined) {
      return [];
    }
    const literal = this.literal(node);
    if (literal === undefined) {
      return [];
    }
    const message = this.problem(literal, type);
    if (message === undefined) {
      return [];
    }
    const token = node.findDirectExpression(Expressions.Constant)?.getFirstToken() ?? node.getFirstToken();
    return [Issue.atToken(file, token, message, this.getMetadata().key, this.conf.severity)];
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

  /** the content of a character or integer literal that is the whole node, undefined for anything else */
  private literal(node: ExpressionNode): ILiteral | undefined {
    // VALUE literal of DATA and CONSTANTS has the keyword in front
    const expected = node.get() instanceof Expressions.Value ? 2 : 1;
    if (node.getChildren().length !== expected) {
      return undefined;
    }
    const constant = node.findDirectExpression(Expressions.Constant);
    if (constant === undefined || constant.getChildren().length !== 1) {
      return undefined;
    }
    const integer = constant.findDirectExpression(Expressions.Integer);
    if (integer !== undefined) {
      return {value: integer.getTokens().map(t => t.getStr()).join(""), integer: true};
    }
    const strings = constant.findDirectExpression(Expressions.ConstantString);
    if (strings === undefined || strings.getChildren().length !== 1) {
      return undefined;
    }
    const str = strings.getFirstToken().getStr();
    const quote = str.charAt(0);
    if (quote !== "'" && quote !== "`") {
      return undefined;
    }
    return {value: str.slice(1, -1).split(quote + quote).join(quote), integer: false};
  }

}
