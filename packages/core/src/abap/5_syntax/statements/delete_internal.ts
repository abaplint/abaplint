import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Target} from "../expressions/target";
import {Source} from "../expressions/source";
import {ComponentCompare} from "../expressions/component_compare";
import {ComponentCond} from "../expressions/component_cond";
import {StatementSyntax} from "../_statement_syntax";
import {ILookupResult} from "../../../ddic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {TableAccessType, TableType, VoidType} from "../../types/basic";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkDynamicKeyNames, readDynamicNames, usesSecondaryKey} from "../_using_key";
import {checkSecondaryKeyWhere} from "../_itab_where";
import {TableExpression} from "../expressions/table_expression";

export class DeleteInternal implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    if (checkDynamicKeyNames(node, input) === false) {
      return;
    }


    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    let targetType: AbstractType | undefined = undefined;
    let tableType: TableType | undefined = undefined;
    const target = node.findDirectExpression(Expressions.Target);
    // "DELETE ADJACENT DUPLICATES FROM itab" and "DELETE DUPLICATES FROM itab"
    const duplicates = node.findDirectTokenByText("DUPLICATES") !== undefined;
    if (target) {
      if (TableExpression.checkNotTable(input, target, "DELETE")) {
        return;
      }
      const targetName = target.concatTokens();
      let tabl: ILookupResult | undefined = undefined;
      const localVariable = input.scope.findVariable(targetName);
      if (localVariable === undefined && duplicates === false && node.getChildren().length === 5 && node.getChildren()[2].concatTokens().toUpperCase() === "FROM") {
        // it might be a database table
        const found = input.scope.getDDIC()?.lookupTableOrView(targetName);
        if (found?.object !== undefined) {
          tabl = found;
          input.scope.getDDICReferences().addUsing(input.scope.getParentObj(), {object: tabl.object});
        }
      }
      if (tabl === undefined) {
        const ambigiousVoids = input.scope.getRegistry().getConfig().getSyntaxSetttings().ambigiousVoids || [];
        if (ambigiousVoids.some(name => name.toUpperCase() === targetName.toUpperCase())) {
          targetType = VoidType.get(targetName);
        } else {
          targetType = Target.runSyntax(target, input);
        }
        // "DELETE itab." deletes the current line of a LOOP, which can be active in a caller. It is an implicit index operation
        // and does not use a header line
        const currentLine = node.getChildren().length === 3;
        if (node.findDirectTokenByText("TABLE") === undefined
            && duplicates === false
            && (currentLine || node.findDirectTokenByText("FROM") || node.findDirectTokenByText("INDEX"))
            && targetType instanceof TableType
            && targetType.getAccessType() === TableAccessType.hashed
            && usesSecondaryKey(node) === false) {
          const message = "Implicit or explicit index operation on hashed table is not possible";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
        // "DELETE TABLE itab." uses the header line, generically typed tables are not checked statically
        if (targetType instanceof TableType
            && targetType.isWithHeader() === false
            && targetType.isGeneric() === false
            && node.getChildren().length === 4
            && node.findDirectTokenByText("TABLE") !== undefined) {
          const message = "Table does not have header line";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
        if (targetType instanceof TableType) {
          tableType = targetType;
          targetType = targetType.getRowType();
        }
      }
    }

    for (const t of node.findDirectExpressions(Expressions.ComponentCompare)) {
      ComponentCompare.runSyntax(t, input, targetType);
    }

    for (const t of node.findDirectExpressions(Expressions.ComponentCond)) {
      ComponentCond.runSyntax(t, input, targetType);

      if (tableType !== undefined && node.findDirectTokenByText("USING") !== undefined) {
        const message = checkSecondaryKeyWhere(node, t, tableType, "DELETE", input);
        if (message !== undefined) {
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
      }
    }

    readDynamicNames(node, input);

  }
}
