import * as Expressions from "../../2_statements/expressions";
import {StatementNode, TokenNode} from "../../nodes";
import {Dynamic} from "../expressions/dynamic";
import {Source} from "../expressions/source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {Target} from "../expressions/target";
import {DataType, TableAccessType, TableType, UnknownType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {InlineFS} from "../expressions/inline_fs";
import {FSTarget} from "../expressions/fstarget";
import {StatementSyntax} from "../_statement_syntax";
import {checkDynamicKeyNames} from "../_using_key";
import {referenceInto, referenceIntoTarget} from "../_reference_into";
import {TypeUtils} from "../_type_utils";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkFieldSymbolTyping} from "../_typing_check";

// todo: issue error for short APPEND if the source is without header line
export class Append implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    if (checkDynamicKeyNames(node, input) === false) {
      return;
    }


    let targetType: AbstractType | undefined = undefined;

    const reference = referenceIntoTarget(node);
    // the table, the short form "APPEND itab REFERENCE INTO ref." has none
    const target = node.findDirectExpressions(Expressions.Target).find(t => t !== reference);
    if (target) {
      if (target.findDirectExpression(Expressions.TableExpression) !== undefined) {
        const message = "APPEND, table expression not allowed in target";
        input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
        return;
      }
      targetType = Target.runSyntax(target, input);
    }

    // a hashed table has no index, APPEND adds at the end, and ANY TABLE might be hashed
    if (targetType instanceof TableType && targetType.getAccessType() === TableAccessType.hashed) {
      const message = "Implicit or explicit index operation on hashed table is not possible";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    } else if (targetType instanceof TableType && targetType.getAccessType() === TableAccessType.any) {
      const message = "Explicit or implicit index operations cannot be used on tables with types \"HASHED TABLE\" or \"ANY TABLE\"";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    // short form "APPEND itab ASSIGNING <fs>." appends the header line to the body of itab
    const tableType = target === undefined ? this.shortFormTable(node, input) : targetType;

    const fsTarget = node.findExpressionAfterToken("ASSIGNING");
    const assigning = fsTarget?.get() instanceof Expressions.FSTarget ? fsTarget : undefined;
    if (assigning || reference) {
      if (!(tableType instanceof TableType) && !(tableType instanceof VoidType) && !(tableType instanceof UnknownType)) {
        const message = "APPEND to non table type, " + tableType?.constructor.name;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      const rowType = tableType instanceof TableType ? tableType.getRowType() : tableType;
      if (assigning) {
        FSTarget.runSyntax(assigning, input, InlineFS.typeForTableRow(rowType));
        // with CASTING the row takes the type of the field symbol
        const casting = node.findDirectTokenByText("CASTING") !== undefined;
        if (casting === false && checkFieldSymbolTyping(assigning, rowType, input)) {
          return;
        }
      } else if (reference) {
        referenceInto(reference, rowType, input);
      }
    }

    let source = node.findDirectExpression(Expressions.SimpleSource4);
    if (source === undefined) {
      source = node.findDirectExpression(Expressions.Source);
    }
    if (source) {
      checkParenthesizedOperand(source, input);
      if (source.getFirstToken().getStr().toUpperCase() === "VALUE"
          && source.findDirectExpression(Expressions.TypeNameOrInfer) !== undefined
          && node.findDirectTokenByText("LINES") === undefined
          && target?.concatTokens().toUpperCase() === "VALUE") {
// when appending to a table named VALUE, the VALUE operator is read as the short form without work area
        const message = `An explicit work area is necessary in the OO context. Use "APPEND wa TO VALUE [SORTED BY]".`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      if (targetType !== undefined
          && !(targetType instanceof TableType)
          && !(targetType instanceof UnknownType)
          && !(targetType instanceof VoidType)) {
        const message = `Append, target not a table type (${targetType.constructor.name})`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }

      let rowType: AbstractType | undefined = undefined;
      if (targetType instanceof TableType) {
        rowType = targetType.getRowType();
      } else if (targetType instanceof VoidType) {
        rowType = targetType;
      }
      // the operand of LINES OF is a table, it gives no type to "#"
      const lines = node.findDirectTokenByText("LINES") !== undefined;
      let sourceType = Source.runSyntax(source, input, lines ? undefined : rowType);

      if (lines) {
        // hmm, checking only the row types are compatible will not check the table type, e.g. sorted or hashed
        // a generically typed dref->* is checked at runtime, except FROM idx1 TO idx2, which expect an index table
        const genericLines = sourceType instanceof DataType
          && source.concatTokens().replace(/\s/g, "").endsWith("->*")
          && node.findDirectTokenByText("FROM") === undefined
          && node.getChildren().filter(c => c instanceof TokenNode && c.getFirstToken().getStr().toUpperCase() === "TO").length === 1;
        if (sourceType instanceof TableType) {
          sourceType = sourceType.getRowType();
        } else if (genericLines) {
          sourceType = VoidType.get(CheckSyntaxKey);
        } else if (!(sourceType instanceof VoidType) && !(sourceType instanceof UnknownType)) {
          const message = "LINES OF must be a table type";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
        if (targetType instanceof TableType) {
          targetType = targetType.getRowType();
        }
        if (new TypeUtils(input.scope).isAssignable(sourceType, targetType) === false) {
          const message = "Incompatible types";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
      } else {
        if (new TypeUtils(input.scope).isAssignable(sourceType, rowType) === false) {
          const message = "Incompatible types";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
      }
    }

    const from = node.findExpressionAfterToken("FROM");
    if (from && from.get() instanceof Expressions.Source) {
      Source.runSyntax(from, input);
    }
    const to = node.findExpressionAfterToken("TO");
    if (to && to.get() instanceof Expressions.Source) {
      Source.runSyntax(to, input);
    }
    const step = node.findExpressionAfterToken("STEP");
    if (step && step.get() instanceof Expressions.Source) {
      Source.runSyntax(step, input);
    }

    for (const d of node.findDirectExpressions(Expressions.Dynamic)) {
      Dynamic.runSyntax(d, input);
    }

  }

  /** the table of the short form without TO, "APPEND itab ASSIGNING <fs>.", the source is a table with header line */
  private shortFormTable(node: StatementNode, input: SyntaxInput): AbstractType | undefined {
    const source = node.findDirectExpression(Expressions.SimpleSource4) ?? node.findDirectExpression(Expressions.Source);
    if (source === undefined) {
      return undefined;
    }
    const type = input.scope.findVariable(source.concatTokens())?.getType();
    if (type instanceof TableType && type.isWithHeader() === false) {
      return undefined;
    }
    return type;
  }
}