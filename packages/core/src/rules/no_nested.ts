import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import * as Expressions from "../abap/2_statements/expressions";
import * as Structures from "../abap/3_structures/structures";
import {BuiltIn} from "../abap/5_syntax/_builtin";
import {ExpressionNode, StatementNode, StructureNode} from "../abap/nodes";

export class NoNestedConf extends BasicRuleConfig {
  /** Nothing is reported unless it is set */
  public enabled: boolean = false;
  /** Report method calls and constructor expressions inside the parentheses of another call or constructor expression */
  public expressions: boolean = true;
  /** Report BEGIN OF inside BEGIN OF, in TYPES, DATA, CLASS-DATA, STATICS and CONSTANTS */
  public declarations: boolean = true;
  /** Allow nested method calls with at most one parameter, up to two levels below the outermost call or constructor expression */
  public allowSimpleCalls: boolean = false;
  /** Allow CONV, EXACT, CORRESPONDING, REF and CAST inside other expressions, and any constructor expression directly behind BASE */
  public allowSimpleConstructors: boolean = false;
}

const MAX_SIMPLE_LEVEL = 2;
const SIMPLE_CONSTRUCTORS = new Set(["CONV", "EXACT", "CORRESPONDING", "REF", "CAST"]);

type Finding = {token: AbstractToken, message: string};

export class NoNested extends ABAPRule {
  private conf = new NoNestedConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "no_nested",
      title: "No nesting of calls, constructor expressions and declarations",
      shortDescription: `Reports nested method calls, nested constructor expressions and nested BEGIN OF`,
      extendedInformation: `Nothing is reported unless "enabled" is set.

Option expressions: a method call or constructor expression inside the parentheses of another one, one issue per statement.
- method chains are not nesting, a( )->b( ) is allowed, but c( ) is nested in a( )->b( c( ) )
- built-in functions are ignored, lines( a( ) ) and a( lines( tab ) ) are allowed, but b( ) is nested in a( lines( b( ) ) )
- the parentheses of rows, as in VALUE #( ( x = 1 ) ( x = 2 ) ), are ignored
- the arguments of statements, such as CALL FUNCTION or CALL METHOD without parentheses, are not nested in a call

Option allowSimpleCalls: nested method calls are allowed if at most one parameter is passed, and there are at most three calls
or constructor expressions in total, as in a( b( c( ) ) ). Nested constructor expressions are still reported.

Option allowSimpleConstructors: CONV, EXACT, CORRESPONDING, REF and CAST are allowed inside another call or constructor expression,
as in a( CONV #( b ) ), and any constructor expression is allowed directly behind BASE, as in VALUE #( BASE VALUE #( ) x = 1 ).
What is inside of them is still checked, and they count as a level for allowSimpleCalls. Both options can be combined.

Option declarations: BEGIN OF inside BEGIN OF. The structures in a COMMON PART are not nested.

There is no quick fix: moving a nested expression to a variable can change when, and if, it is evaluated.

The rules single_use_expression_temp and prefer_inline_cast suggest the opposite, do not combine them with this rule.`,
      tags: [RuleTag.SingleFile],
      badExample: `result = calculate( convert( value ) ).

TYPES: BEGIN OF ty_outer,
         BEGIN OF inner,
           field TYPE i,
         END OF inner,
       END OF ty_outer.`,
      goodExample: `DATA(converted) = convert( value ).
result = calculate( converted ).

TYPES: BEGIN OF ty_inner,
         field TYPE i,
       END OF ty_inner.
TYPES: BEGIN OF ty_outer,
         inner TYPE ty_inner,
       END OF ty_outer.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: NoNestedConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): readonly Issue[] {
    if (this.conf.enabled !== true) {
      return [];
    }

    const findings: Finding[] = [];
    if (this.conf.expressions === true) {
      for (const statement of file.getStatements()) {
        const found = this.findExpression(statement, 0);
        if (found !== undefined) {
          findings.push(found);
        }
      }
    }

    const structure = file.getStructure();
    if (this.conf.declarations === true && structure) {
      this.findDeclarations(structure, findings);
    }

    return findings.map(f => Issue.atToken(file, f.token, f.message, this.getMetadata().key, this.conf.severity));
  }

  /** returns the first nested expression, "level" is the number of calls and constructor expressions around the node,
   * "base" is the first token of the source behind the BASE around the node */
  private findExpression(node: StatementNode | ExpressionNode, level: number, base?: AbstractToken): Finding | undefined {
    const type = node.get();
    const canConstruct = type instanceof Expressions.Source
      || type instanceof Expressions.NewObject
      || type instanceof Expressions.Cast;
    const isBase = type instanceof Expressions.ValueBase || type instanceof Expressions.CorrespondingBodyBase;
    const children = node.getChildren();
    let inside = false;

    for (let i = 0; i < children.length; i++) {
      const child = children[i];

      if (!(child instanceof ExpressionNode)) {
        // what follows the closing parenthesis is next to the constructor expression, eg. "CONV i( a ) + b( )"
        if (inside === true && child.getFirstToken().getStr() === ")") {
          inside = false;
        }
        continue;
      }

      if (canConstruct && child.get() instanceof Expressions.TypeNameOrInfer) {
        // the keyword is in front of the type
        const keyword = children[i - 1].getFirstToken();
        if (level > 0 && this.isAllowedConstructor(keyword, base) === false) {
          return {token: keyword, message: `Nested constructor expression ${keyword.getStr().toUpperCase()}`};
        }
        inside = true;
        continue;
      }

      let childLevel = inside ? level + 1 : level;
      if (child.get() instanceof Expressions.MethodCall) {
        // built-in functions are always first in the chain, "me->lines( )" is a method
        const builtIn = i === 0 && type instanceof Expressions.MethodCallChain && this.hasBuiltInName(child);
        if (builtIn === false) {
          const found = this.checkCall(child, childLevel);
          if (found !== undefined) {
            return found;
          }
          childLevel++;
        }
      } else if (type instanceof Expressions.MethodCallBody && child.get() instanceof Expressions.MethodCallParam) {
        // CALL METHOD name( ... ), the name is not part of a MethodCall
        childLevel++;
      }

      const found = this.findExpression(child, childLevel, isBase ? child.getFirstToken() : base);
      if (found !== undefined) {
        return found;
      }
    }

    return undefined;
  }

  private isAllowedConstructor(keyword: AbstractToken, base: AbstractToken | undefined): boolean {
    return this.conf.allowSimpleConstructors === true
      && (keyword === base || SIMPLE_CONSTRUCTORS.has(keyword.getStr().toUpperCase()));
  }

  private checkCall(call: ExpressionNode, level: number): Finding | undefined {
    if (level === 0) {
      return undefined;
    }

    const token = call.getFirstToken();
    const message = `Nested call of ${token.getStr()}`;
    if (this.conf.allowSimpleCalls !== true) {
      return {token, message};
    } else if (this.countParameters(call) > 1) {
      return {token, message: message + ", it has more than one parameter"};
    } else if (level > MAX_SIMPLE_LEVEL) {
      return {token, message: message + `, more than ${MAX_SIMPLE_LEVEL} levels deep`};
    }
    return undefined;
  }

  private hasBuiltInName(call: ExpressionNode): boolean {
    return BuiltIn.searchBuiltin(call.getFirstToken().getStr()) !== undefined;
  }

  /** the number of parameters passed in the call, not the number of parameters the method has */
  private countParameters(call: ExpressionNode): number {
    const param = call.findDirectExpression(Expressions.MethodCallParam);
    const named = param?.findDirectExpression(Expressions.MethodParameters);
    if (named) {
      return this.countNamed(named.findDirectExpression(Expressions.ParameterListS), Expressions.ParameterS)
        + named.findDirectExpressions(Expressions.ParameterListT)
          .reduce((sum, list) => sum + this.countNamed(list, Expressions.ParameterT), 0)
        + named.findDirectExpressions(Expressions.ParameterT).length;
    }

    const list = param?.findDirectExpression(Expressions.ParameterListS);
    if (list) {
      return this.countNamed(list, Expressions.ParameterS);
    }

    // the parentheses and at most one unnamed parameter
    return (param?.getChildren().length ?? 0) > 2 ? 1 : 0;
  }

  private countNamed(list: ExpressionNode | undefined, type: typeof Expressions.ParameterS | typeof Expressions.ParameterT): number {
    return list?.findDirectExpressions(type).length ?? 0;
  }

  private findDeclarations(node: StructureNode, findings: Finding[]): void {
    const type = node.get();
    const begin = node.getFirstStatement();
    const isDeclaration = type instanceof Structures.Types
      || type instanceof Structures.Data
      || type instanceof Structures.ClassData
      || type instanceof Structures.Statics
      || type instanceof Structures.Constants;
    const isCommonPart = isDeclaration && begin !== undefined && /BEGIN OF COMMON PART/i.test(begin.concatTokens());

    for (const child of node.getChildren()) {
      if (!(child instanceof StructureNode)) {
        continue;
      }

      if (isDeclaration && isCommonPart === false && child.get().constructor === type.constructor) {
        // the first token is the shared keyword in a chained statement, so report the name
        const name = child.getFirstStatement()?.getChildren().find(c => c instanceof ExpressionNode)?.getFirstToken();
        if (name !== undefined) {
          findings.push({token: name, message: `Nested BEGIN OF ${name.getStr()}`});
        }
      }
      this.findDeclarations(child, findings);
    }
  }

}
