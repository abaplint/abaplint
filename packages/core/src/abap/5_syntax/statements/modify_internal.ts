import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Dynamic} from "../expressions/dynamic";
import {Source} from "../expressions/source";
import {StatementSyntax} from "../_statement_syntax";
import {Target} from "../expressions/target";
import {FSTarget} from "../expressions/fstarget";
import {ComponentCond} from "../expressions/component_cond";
import {AnyType, StructureType, TableAccessType, TableType, UnknownType, VoidType} from "../../types/basic";
import {referenceInto, referenceIntoTarget} from "../_reference_into";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkFieldSymbolTyping} from "../_typing_check";
import {checkDynamicKeyNames, usesSecondaryKey} from "../_using_key";
import {TableExpression} from "../expressions/table_expression";

export class ModifyInternal implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    if (checkDynamicKeyNames(node, input) === false) {
      return;
    }


    const reference = referenceIntoTarget(node);
    // the table, unless it is dynamic
    const first = node.findFirstExpression(Expressions.Target);
    const target = first === reference ? undefined : first;
    if (TableExpression.checkNotTable(input, target, "MODIFY")) {
      return;
    }
    // it might be a dynamic target
    const targetType = target ? Target.runSyntax(target, input) : undefined;

    // the FROM work area has the row type of the table, used for inferring "#"
    const rowType = targetType instanceof TableType ? targetType.getRowType() : undefined;
    const children = node.getChildren();
    for (let i = 0; i < children.length; i++) {
      const s = children[i];
      if (s instanceof ExpressionNode && s.get() instanceof Expressions.Source) {
        const isFrom = children[i - 1]?.concatTokens().toUpperCase() === "FROM";
        Source.runSyntax(s, input, isFrom ? rowType : undefined);
      }
    }

    if (target) {
      if (targetType instanceof VoidType
          || targetType instanceof AnyType
          || targetType instanceof UnknownType) {
        // ok
      } else if (targetType instanceof TableType) {
        if (node.findDirectTokenByText("TABLE") === undefined
            && node.findDirectTokenByText("INDEX")
            && targetType.getAccessType() === TableAccessType.hashed
            && usesSecondaryKey(node) === false) {
          const message = "Implicit or explicit index operation on hashed table is not possible";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
        if (node.findDirectTokenByText("TABLE")
            && node.findDirectTokenByText("INDEX")
            && targetType.isWithHeader() === false) {
          // MODIFY TABLE INDEX
          const message = "Table does not have header line";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
        if (node.findDirectTokenByText("FROM") === undefined
            && targetType.isWithHeader() === false) {
          // short form, the header line is the work area, eg. "MODIFY itab."
          const message = "Table does not have header line";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
      } else if (targetType instanceof StructureType) {
        // it might originate from a TABLES statement
        if (target.concatTokens().toUpperCase() !== targetType.getDDICName()) {
          const message = "Not an internal table";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
      } else {
        const message = "Not an internal table";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    const fstarget = node.findDirectExpression(Expressions.FSTarget);
    if (node.findDirectTokenByText("WHERE") !== undefined
        && (fstarget !== undefined || reference !== undefined)) {
      // the result additions point to one modified row
      const message = "ASSIGNING and REFERENCE INTO are only possible for a single row, not with WHERE";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    if (reference) {
      referenceInto(reference, rowType ?? targetType, input);
    }

    if (fstarget) {
      // ASSIGNING has the meaning of READ TABLE, FIELD-SYMBOL( ) gets the row type
      FSTarget.runSyntax(fstarget, input, rowType ?? targetType);
      if (checkFieldSymbolTyping(fstarget, rowType, input)) {
        return;
      }
    }

    for (const t of node.findDirectExpressions(Expressions.ComponentCond)) {
      ComponentCond.runSyntax(t, input);
    }

    for (const d of node.findDirectExpressions(Expressions.Dynamic)) {
      Dynamic.runSyntax(d, input);
    }

  }
}