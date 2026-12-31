import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../../nodes";
import {InlineFS} from "../expressions/inline_fs";
import {Source} from "../expressions/source";
import {checkParenthesizedOperand, constructors, isArithmetic, withoutParentheses} from "../_parenthesized_operand";
import {BuiltInCall} from "../_builtin_call";
import {Target} from "../expressions/target";
import {FSTarget} from "../expressions/fstarget";
import {AbstractType} from "../../types/basic/_abstract_type";
import {AnyType, CGenericType, CharacterType, DataType, Integer8Type, IntegerType,
  StringType, TableAccessType, TableType, UnknownType, VoidType} from "../../types/basic";
import {StatementSyntax} from "../_statement_syntax";
import {checkDynamicKeyNames} from "../_using_key";
import {referenceInto, referenceIntoTarget} from "../_reference_into";
import {TypeUtils} from "../_type_utils";
import {booleanFunction} from "../_boolean_function";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkFieldSymbolTyping} from "../_typing_check";

export class InsertInternal implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    if (checkDynamicKeyNames(node, input) === false) {
      return;
    }


    let targetType: AbstractType | undefined;
    const reference = referenceIntoTarget(node);
    // the table, the short form "INSERT wa INDEX idx REFERENCE INTO ref." has none
    const t = node.findDirectExpressions(Expressions.Target).find(e => e !== reference);
    if (t?.findDirectExpression(Expressions.TableExpression) !== undefined) {
      // a system refuses itab[ 1 ]-comp as the table of INSERT, as it does for APPEND
      const message = "INSERT, table expression not allowed in target";
      input.issues.push(syntaxIssue(input, t.getFirstToken(), message));
      return;
    } else if (t) {
      targetType = Target.runSyntax(t, input);
    }
    const tableType = targetType;
    // a generically typed dref->* is checked at runtime, except where an index table is expected
    const genericByKey = targetType instanceof DataType
      && t?.getLastChild()?.get() instanceof Expressions.Dereference
      && node.findDirectTokenByText("TABLE") !== undefined;
    if (!(targetType instanceof TableType)
        && !(targetType instanceof VoidType)
        && !(targetType instanceof AnyType)
        && !(targetType instanceof UnknownType)
        && genericByKey === false
        && targetType !== undefined) {
      const message = "INSERT target must be a table";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    } else if (targetType instanceof TableType
        && node.findDirectTokenByText("LINES") === undefined) {
      targetType = targetType.getRowType();
    }

    const initial = node.findDirectTokenByText("INITIAL") !== undefined;
    let source: ExpressionNode | undefined;
    if (initial === false) {
      source = node.findDirectExpression(Expressions.SimpleSource4);
      if (source === undefined) {
        source = node.findDirectExpression(Expressions.Source);
      }
    }
    checkParenthesizedOperand(source, input);
    const sourceType = source ? Source.runSyntax(source, input, targetType) : targetType;

    if (targetType === undefined
        && !(sourceType instanceof TableType)
        && !(sourceType instanceof VoidType)
        && !(sourceType instanceof AnyType)
        && !(sourceType instanceof UnknownType)) {
      const message = "INSERT target must be a table";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const afterAssigning = node.findExpressionAfterToken("ASSIGNING");
    if (node.findDirectTokenByText("LINES") !== undefined
        && (afterAssigning !== undefined || reference !== undefined)) {
      // the result additions point to one inserted row
      const message = "ASSIGNING and REFERENCE INTO are only possible for a single row, not with LINES OF";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    // ASSIGNING and REFERENCE INTO point to the inserted row, of the row type of the table
    const tableRowType = tableType instanceof TableType ? tableType.getRowType() : undefined;
    if (afterAssigning?.get() instanceof Expressions.FSTarget) {
      const inlinefs = afterAssigning?.findDirectExpression(Expressions.InlineFS);
      if (inlinefs) {
        InlineFS.runSyntax(inlinefs, input, tableRowType ?? sourceType);
      } else {
        FSTarget.runSyntax(afterAssigning, input, undefined);
        if (checkFieldSymbolTyping(afterAssigning, tableRowType, input)) {
          return;
        }
      }
    }

    if (initial === false) {
      // INTO TABLE itab needs a compatible data object, INTO itab [INDEX idx] converts it to the row type
      const byKey = node.findDirectTokenByText("TABLE") !== undefined;
      let error = false;
      if (targetType instanceof TableType && targetType.isWithHeader() && sourceType instanceof TableType) {
        // LINES OF into a table with header line, compare the row types
        error = new TypeUtils(input.scope).isAssignable(sourceType.getRowType(), targetType.getRowType()) === false;
      } else if (new TypeUtils(input.scope).isAssignable(sourceType, targetType) === false) {
        error = true;
      } else if (byKey === true) {
        error = this.isIncompatible(source, sourceType, targetType, input);
      }

      if (error === true) {
        const message = "Types not compatible";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    // INTO itab [INDEX idx], not INTO TABLE itab, is an index operation
    if (t !== undefined && node.findExpressionAfterToken("INTO") === t
        && tableType instanceof TableType && tableType.getAccessType() === TableAccessType.hashed) {
      const message = "Implicit or explicit index operation on hashed table is not possible";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    } else if (t !== undefined && node.findExpressionAfterToken("INTO") === t
        && tableType instanceof TableType && tableType.getAccessType() === TableAccessType.any) {
      // ANY TABLE might be hashed
      const message = "Explicit or implicit index operations cannot be used on tables with types \"HASHED TABLE\" or \"ANY TABLE\"";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    if (reference) {
      referenceInto(reference, tableRowType ?? sourceType, input);
    }

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      if (s === source) {
        continue;
      }
      Source.runSyntax(s, input, targetType);
    }

  }

  /** INSERT ... INTO TABLE converts the result of a constructor expression, also with a chain behind it like
   * "CAST lcl( ref )->field", of a calculation and of a numeric built-in function to the row type, as INTO itab INDEX does.
   * A data object, a method call, a table expression and a string expression have to be compatible */
  private isConverted(source: ExpressionNode | undefined, input: SyntaxInput): boolean {
    if (source === undefined || source.findDirectTokenByText("&&") !== undefined) {
      return false;
    } else if (isArithmetic(withoutParentheses(source), {bit: true})) {
      return true;
    }

    let first = source.getFirstChild();
    if (first instanceof TokenNode) {
      return constructors.has(first.concatTokens().toUpperCase());
    } else if (first?.get() instanceof Expressions.MethodCallChain) {
      first = first.getFirstChild();
    }
    if (first?.get() instanceof Expressions.Cast || first?.get() instanceof Expressions.NewObject) {
      return true;
    }

    const call = BuiltInCall.fromSource(source, input);
    return call !== undefined && BuiltInCall.isNumeric(call);
  }

  /** the types can be converted, but INSERT ... INTO TABLE does not convert the work area */
  private isIncompatible(source: ExpressionNode | undefined, sourceType: AbstractType | undefined,
                         targetType: AbstractType | undefined, input: SyntaxInput): boolean {
    const bool = booleanFunction(source);
    if (bool !== undefined && targetType !== undefined) {
      return this.isBooleanIncompatible(bool, targetType);
    } else if (this.isConverted(source, input)) {
      return false;
    }

    if (sourceType instanceof IntegerType && targetType instanceof Integer8Type) {
      return true;
    } else if (source?.getChildren().length === 1
        && new TypeUtils(input.scope).isPackedConstant(sourceType)
        && (targetType instanceof IntegerType || targetType instanceof Integer8Type)) {
      // a literal of type p
      return true;
    } else if (sourceType instanceof CharacterType && targetType instanceof StringType) {
      return true;
    } else if ((sourceType instanceof StringType || sourceType instanceof CharacterType)
        && sourceType.getAbstractTypeData()?.derivedFromConstant !== true
        && source?.findDirectExpression(Expressions.Constant) === undefined
        && TypeUtils.isNumeric(targetType)) {
      // a character-like data object into a table with a numeric row type
      return true;
    }
    // a character literal of different length than the row type
    return sourceType instanceof CharacterType
      && targetType instanceof CharacterType
      && sourceType.getAbstractTypeData()?.derivedFromConstant === true
      && sourceType.getLength() !== targetType.getLength();
  }

  /** the result of both functions fits a string row, that of xsdbool( ) also a row of type c LENGTH 1 */
  private isBooleanIncompatible(name: "BOOLC" | "XSDBOOL", rowType: AbstractType): boolean {
    if (rowType instanceof CharacterType) {
      return name === "BOOLC" || rowType.getLength() !== 1;
    } else if (rowType instanceof CGenericType) {
      return name === "BOOLC";
    }
    return !(rowType instanceof StringType
      || rowType instanceof AnyType
      || rowType instanceof DataType
      || rowType instanceof VoidType
      || rowType instanceof UnknownType);
  }
}
