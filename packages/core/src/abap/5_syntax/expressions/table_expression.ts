import {ExpressionNode} from "../../nodes";
import {INode} from "../../nodes/_inode";
import * as Expressions from "../../2_statements/expressions";
import {Dynamic} from "./dynamic";
import {Source} from "./source";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../..";
import {IntegerType, TableType} from "../../types/basic";
import {ComponentChain} from "./component_chain";
import {AbstractToken} from "../../1_lexer/tokens/abstract_token";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";

export class TableExpression {
  /** below v750 the object component selector "->" cannot follow a table expression, eg. "itab[ 1 ]-ref->meth( )",
   *  returns true and adds an issue if not allowed */
  public static checkArrowAfter(input: SyntaxInput, arrow: AbstractToken): boolean {
    if (releaseAtLeast(input.scope.getRelease(), Release.v750)
        || input.scope.getLanguageVersion() === LanguageVersion.Cloud
        || input.scope.getOpenABAP()) {
      return false;
    }
    const message = "Object component selector \"->\" after table expression not possible below v750";
    input.issues.push(syntaxIssue(input, arrow, message));
    return true;
  }

  /** a table expression cannot be followed directly by an offset/length, eg. "itab[ 1 ]+1(2)",
   *  returns true and adds an issue if it is */
  public static checkOffsetAfter(input: SyntaxInput, children: readonly INode[]): boolean {
    const index = children.findIndex(c => c.get() instanceof Expressions.FieldOffset || c.get() instanceof Expressions.FieldLength);
    if (index > 0 && children[index - 1].get() instanceof Expressions.TableExpression) {
      const message = "Offset/length cannot follow a table expression directly";
      input.issues.push(syntaxIssue(input, children[index].getFirstToken(), message));
      return true;
    }
    return false;
  }

  /** the memory area of ASSIGN and the operand of REF cannot be a chaining of a table expression with offset/length,
   *  eg. "itab[ 1 ]-comp+1(2)", returns true and adds an issue if it is */
  public static checkOffsetInChain(input: SyntaxInput, source: ExpressionNode | undefined, statement: string): boolean {
    const chain = source?.getChildren().length === 1 ? source.findDirectExpression(Expressions.FieldChain) : undefined;
    if (chain === undefined || chain.findDirectExpression(Expressions.TableExpression) === undefined) {
      return false;
    }
    const offset = chain.findDirectExpression(Expressions.FieldOffset) || chain.findDirectExpression(Expressions.FieldLength);
    if (offset === undefined) {
      return false;
    }
    const message = statement + ", offset/length not possible after a table expression";
    input.issues.push(syntaxIssue(input, offset.getFirstToken(), message));
    return true;
  }

  /** the table of SORT, DELETE and MODIFY is not a result position, it cannot be a table expression,
   *  returns true and adds an issue if it is */
  public static checkNotTable(input: SyntaxInput, target: ExpressionNode | undefined, statement: string): boolean {
    if (target?.findDirectExpression(Expressions.TableExpression) === undefined) {
      return false;
    }
    const message = statement + ", table expression not allowed as the table";
    input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
    return true;
  }

  /** the operand of GET REFERENCE OF is a data object, not a result position, it cannot be a table expression or a
   *  chaining of one, eg. "itab[ 1 ]-comp", returns true and adds an issue if it is */
  public static checkNotDataObject(input: SyntaxInput, source: ExpressionNode | undefined, statement: string): boolean {
    const chain = source?.findDirectExpression(Expressions.FieldChain);
    if (chain?.findDirectExpression(Expressions.TableExpression) === undefined) {
      return false;
    }
    const message = statement + ", table expression not allowed as the data object";
    input.issues.push(syntaxIssue(input, chain.getFirstToken(), message));
    return true;
  }

  public static runSyntax(node: ExpressionNode | undefined, input: SyntaxInput, rowType: AbstractType | undefined) {
    if (node === undefined) {
      return;
    }

    let context = rowType;
    if (context instanceof TableType) {
      context = context.getRowType();
    }

    if (node.getChildren().length === 3 || node.findDirectTokenByText("INDEX")) {
      // the index is a numeric expression position of type "i", eg. "itab[ CONV #( foo ) ]"
      const s = node.findDirectExpression(Expressions.Source);
      Source.runSyntax(s, input, IntegerType.get());
    } else {
      let fieldType: AbstractType | undefined = undefined;
      for (const c of node.getChildren()) {
        if (c instanceof ExpressionNode && c.get() instanceof Expressions.ComponentChainSimple) {
          fieldType = ComponentChain.runSyntax(context, c, input);
        } else if (c instanceof ExpressionNode && c.get() instanceof Expressions.Dynamic) {
          // "(name) = source", the component is not known
          Dynamic.runSyntax(c, input);
          fieldType = undefined;
        } else if (c instanceof ExpressionNode && c.get() instanceof Expressions.Source) {
          Source.runSyntax(c, input, fieldType);
        }
      }
    }
  }
}