import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {Constant as ConstantSyntax} from "../abap/5_syntax/expressions/constant";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {BuiltInMethod} from "../abap/5_syntax/_builtin";
import {ExpressionNode, TokenNode} from "../abap/nodes";
import {MethodDefinition} from "../abap/types";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {Integer8Type, IntegerType} from "../abap/types/basic";
import {EditHelper} from "../edit_helper";
import {Issue} from "../issue";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {ABAPFile} from "../abap/abap_file";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IRegistry} from "../_iregistry";
import {chainType, resolvedAt} from "./_type_lookup";

export class IntegerDivisionRoundsConf extends BasicRuleConfig {
  /** Report every "/" in an assignment where all operands and the target are integers, not only the
   * ceiling idiom and divisions inside ceil( ), floor( ) and trunc( ) */
  public allIntegerDivisions: boolean = false;
}

// the numeric functions whose argument is part of the arithmetic expression
const NUMERIC_FUNCTIONS = ["CEIL", "FLOOR", "TRUNC", "ABS", "SIGN"];
const ROUNDING_FUNCTIONS = ["CEIL", "FLOOR", "TRUNC"];

/** One level of an arithmetic expression, the operands and the operators between them */
type Operand = {node: ExpressionNode, inner?: ExpressionNode, text: string};
type Chain = {operands: Operand[], operators: ExpressionNode[]};

type Division = {operator: ExpressionNode, kind: "ceiling" | "function" | "plain"};

export class IntegerDivisionRounds implements IRule {
  private reg: IRegistry;
  private conf = new IntegerDivisionRoundsConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "integer_division_rounds",
      title: "Integer division with / rounds",
      shortDescription: `Finds "/" with integer operands and an integer target where a whole-number quotient is meant`,
      extendedInformation: `When all operands and the target of an assignment are of type i, int1, int2 or int8, the
calculation type is integer and "/" rounds the quotient commercially, 4 / 3 gives 1 but 5 / 3 gives 2.
An inline declaration counts as integer target when all operands are integers.

Reported are the shapes where a truncated quotient is meant:
* the ceiling idiom "( x + y - 1 ) / y", the addends in any order, where DIV gives the ceiling for
  positive values. The quick fix replaces "/" with DIV
* a division as argument of ceil( ), floor( ) or trunc( ), "ceil( a / b )", the quotient is already
  rounded before the function sees it. There is no quick fix, use "( a + b - 1 ) DIV b" for the ceiling
  of positive values, DIV for floor( ) and trunc( ) of positive values, or a packed or decfloat operand

With the option allIntegerDivisions every "/" of such an assignment is reported.

Not reported are assignments with an operand or target of type p, f, decfloat or any other type, with an
operand whose type is not known, and other statements.`,
      tags: [RuleTag.Quickfix],
      badExample: `DATA total_count TYPE i.
DATA page_size TYPE i.
DATA total_pages TYPE i.
total_pages = ( total_count + page_size - 1 ) / page_size.`,
      goodExample: `DATA total_count TYPE i.
DATA page_size TYPE i.
DATA total_pages TYPE i.
total_pages = ( total_count + page_size - 1 ) DIV page_size.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: IntegerDivisionRoundsConf) {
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
        if (!(statement.get() instanceof Statements.Move)) {
          continue;
        }
        const children = statement.getChildren();
        // "target = source" and "a = b = source", not MOVE, ?= and the calculation assignments
        if (!(children[0].get() instanceof Expressions.Target)
            || children[1]?.concatTokens() !== "=") {
          continue;
        }
        const source = statement.findDirectExpression(Expressions.Source);
        if (source === undefined || source.findFirstExpression(Expressions.ArithOperator) === undefined) {
          continue;
        }

        const scope = syntax.spaghetti.lookupPosition(statement.getFirstToken().getStart(), file.getFilename());
        if (scope === undefined || this.allInteger(source, scope) === false) {
          continue;
        }
        let inline = false;
        let targetsInteger = true;
        for (const target of statement.findDirectExpressions(Expressions.Target)) {
          if (target.findDirectExpression(Expressions.InlineData) !== undefined) {
            inline = true;
          } else if (this.isInteger(chainType(target.getChildren(), scope)) === false) {
            targetsInteger = false;
          }
        }
        if (targetsInteger === false || (inline === true && statement.findDirectExpressions(Expressions.Target).length > 1)) {
          continue;
        }

        for (const division of this.divisions(source, scope)) {
          issues.push(this.issue(file, division));
        }
      }
    }

    return issues;
  }

  private issue(file: ABAPFile, division: Division): Issue {
    const token = division.operator.getFirstToken();
    const key = this.getMetadata().key;
    if (division.kind === "ceiling") {
      const fix = EditHelper.replaceToken(file, token, "DIV");
      return Issue.atToken(file, token, `"/" with integers rounds the quotient, use DIV for the ceiling`,
                           key, this.conf.severity, fix);
    } else if (division.kind === "function") {
      return Issue.atToken(file, token, `"/" with integers rounds the quotient before the rounding function sees it`,
                           key, this.conf.severity);
    }
    return Issue.atToken(file, token, `"/" with integers rounds the quotient commercially`, key, this.conf.severity);
  }


  /** The operands and operators of one level of an arithmetic expression, "a + b * c". The source is parsed
   * right-recursive, the operators come without precedence */
  private chain(source: ExpressionNode): Chain | undefined {
    const ret: Chain = {operands: [], operators: []};
    let current: ExpressionNode | undefined = source;
    while (current !== undefined) {
      let children: readonly (TokenNode | ExpressionNode)[] = current.getChildren();
      let next: ExpressionNode | undefined = undefined;
      const last = children[children.length - 1];
      const operator = children[children.length - 2];
      if (children.length >= 3
          && last instanceof ExpressionNode && last.get() instanceof Expressions.Source
          && operator instanceof ExpressionNode && operator.get() instanceof Expressions.ArithOperator) {
        next = last;
        ret.operators.push(operator);
        children = children.slice(0, children.length - 2);
      }
      const first = children[0];
      const middle = children[1];
      if (children.length === 1 && first instanceof ExpressionNode) {
        ret.operands.push({node: first, text: this.normalized(first)});
      } else if (children.length === 3
          && first instanceof TokenNode && first.getFirstToken().getStr() === "("
          && middle instanceof ExpressionNode && middle.get() instanceof Expressions.Source) {
        ret.operands.push({node: middle, inner: middle, text: "( " + this.normalized(middle) + " )"});
      } else {
        // a sign, a constructor expression, a string operator, a dereference
        return undefined;
      }
      current = next;
    }
    return ret;
  }

  /** The built-in function name and its argument, when the operand is a call of a numeric function whose
   * argument is part of the calculation */
  private numericCall(operand: Operand, scope: ISpaghettiScopeNode): {name: string, argument: ExpressionNode} | undefined {
    const node = operand.node;
    if (operand.inner !== undefined
        || !(node.get() instanceof Expressions.MethodCallChain)
        || node.getChildren().length !== 1) {
      return undefined;
    }
    const call = node.findDirectExpression(Expressions.MethodCall);
    const name = call?.findDirectExpression(Expressions.MethodName)?.getFirstToken();
    const argument = call?.findDirectExpression(Expressions.MethodCallParam)?.findDirectExpression(Expressions.Source);
    if (name === undefined || argument === undefined
        || NUMERIC_FUNCTIONS.includes(name.getStr().toUpperCase()) === false
        || !(resolvedAt(scope, name.getStart(), [ReferenceType.BuiltinMethodReference]) instanceof BuiltInMethod)) {
      return undefined;
    }
    return {name: name.getStr().toUpperCase(), argument};
  }

  private isInteger(type: AbstractType | undefined): boolean {
    return type !== undefined
      && type.isGeneric() === false
      && (type instanceof IntegerType || type instanceof Integer8Type);
  }

  /** All operands of the arithmetic expression are integers, also inside parentheses and inside the numeric
   * functions whose argument is part of the calculation */
  private allInteger(source: ExpressionNode, scope: ISpaghettiScopeNode): boolean {
    const chain = this.chain(source);
    if (chain === undefined
        || chain.operators.some(o => ["+", "-", "*", "/", "DIV", "MOD"].includes(o.concatTokens().toUpperCase()) === false)) {
      return false;
    }
    for (const operand of chain.operands) {
      const call = this.numericCall(operand, scope);
      if (operand.inner !== undefined) {
        if (this.allInteger(operand.inner, scope) === false) {
          return false;
        }
      } else if (call !== undefined) {
        if (this.allInteger(call.argument, scope) === false) {
          return false;
        }
      } else if (this.isInteger(this.operandType(operand.node, scope)) === false) {
        return false;
      }
    }
    return true;
  }

  private operandType(node: ExpressionNode, scope: ISpaghettiScopeNode): AbstractType | undefined {
    const get = node.get();
    if (get instanceof Expressions.FieldChain) {
      return chainType(node.getChildren(), scope);
    } else if (get instanceof Expressions.Constant) {
      return ConstantSyntax.runSyntax(node);
    } else if (get instanceof Expressions.MethodCallChain) {
      const last = node.getLastChild();
      if (!(last instanceof ExpressionNode) || !(last.get() instanceof Expressions.MethodCall)) {
        return undefined;
      }
      const name = last.findDirectExpression(Expressions.MethodName)?.getFirstToken();
      const method = name === undefined ? undefined : resolvedAt(scope, name.getStart(),
                                                                 [ReferenceType.MethodReference, ReferenceType.BuiltinMethodReference]);
      if (method instanceof MethodDefinition || method instanceof BuiltInMethod) {
        return method.getParameters().getReturning()?.getType();
      }
    }
    return undefined;
  }

  /** The divisions to report in an all-integer arithmetic expression */
  private divisions(source: ExpressionNode, scope: ISpaghettiScopeNode, inRoundingFunction = false): Division[] {
    const ret: Division[] = [];
    const chain = this.chain(source);
    if (chain === undefined) {
      return ret;
    }

    // the argument of ceil( ), floor( ), trunc( ) is only products and quotients, "ceil( a * 100 / b )"
    const onlyProducts = chain.operators.every(o => ["*", "/"].includes(o.concatTokens()));

    chain.operators.forEach((operator, index) => {
      if (operator.concatTokens() !== "/") {
        return;
      }
      if (this.isCeiling(chain, index)) {
        ret.push({operator, kind: "ceiling"});
      } else if (inRoundingFunction && onlyProducts) {
        ret.push({operator, kind: "function"});
      } else if (this.conf.allIntegerDivisions === true) {
        ret.push({operator, kind: "plain"});
      }
    });

    for (const operand of chain.operands) {
      const call = this.numericCall(operand, scope);
      if (operand.inner !== undefined) {
        // "ceil( ( a / b ) )"
        ret.push(...this.divisions(operand.inner, scope, inRoundingFunction && chain.operands.length === 1));
      } else if (call !== undefined) {
        ret.push(...this.divisions(call.argument, scope, ROUNDING_FUNCTIONS.includes(call.name)));
      }
    }
    return ret;
  }

  /** "( x + y - 1 ) / y", the dividend starts the product and the divisor is the whole operand after "/" */
  private isCeiling(chain: Chain, index: number): boolean {
    const previous = chain.operators[index - 1];
    const following = chain.operators[index + 1];
    if ((previous !== undefined && ["+", "-"].includes(previous.concatTokens()) === false)
        || (following !== undefined && following.concatTokens() === "**")) {
      return false;
    }
    let dividend = chain.operands[index].inner;
    let terms = dividend === undefined ? undefined : this.chain(dividend);
    // "( ( x + y - 1 ) )"
    while (terms !== undefined && terms.operators.length === 0) {
      dividend = terms.operands[0].inner;
      terms = dividend === undefined ? undefined : this.chain(dividend);
    }
    if (terms === undefined
        || terms.operands.length !== 3
        || terms.operators.some(o => ["+", "-"].includes(o.concatTokens()) === false)) {
      return false;
    }

    const divisor = chain.operands[index + 1].text;
    const signs = terms.operands.map((_t, i) => i === 0 ? "+" : terms!.operators[i - 1].concatTokens());
    const ones = terms.operands.filter((t, i) => signs[i] === "-" && t.text === "1").length;
    const added = terms.operands.filter((_t, i) => signs[i] === "+");
    return ones === 1 && added.length === 2 && added.some(t => t.text === divisor);
  }

  private normalized(node: ExpressionNode): string {
    return node.concatTokens().toUpperCase().replace(/\s+/g, " ");
  }
}
