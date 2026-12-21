import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {FSTarget} from "../expressions/fstarget";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";
import {checkFieldSymbolTyping} from "../_typing_check";
import {TableType} from "../../types/basic";
import {referenceInto, referenceIntoTarget} from "../_reference_into";
import {AbstractType} from "../../types/basic/_abstract_type";
import {InlineFS} from "../expressions/inline_fs";

export class Collect implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const source = node.findDirectExpression(Expressions.Source);
    if (source) {
      Source.runSyntax(source, input);
    }

    const reference = referenceIntoTarget(node);
    let tableType: AbstractType | undefined = undefined;
    const target = node.findDirectExpression(Expressions.Target);
    if (target && target !== reference) {
      tableType = Target.runSyntax(target, input);
    }

    const rowType = tableType instanceof TableType ? tableType.getRowType() : tableType;
    if (reference) {
      referenceInto(reference, rowType, input);
    }

    const fs = node.findDirectExpression(Expressions.FSTarget);
    if (fs) {
      FSTarget.runSyntax(fs, input, InlineFS.typeForTableRow(rowType));
      if (node.findDirectTokenByText("CASTING") === undefined) {
        checkFieldSymbolTyping(fs, rowType, input);
      }
    }
  }
}