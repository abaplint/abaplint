import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {IntegerType, TableType, UnknownType, VoidType} from "../../types/basic";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {AbstractType} from "../../types/basic/_abstract_type";
import {ReferenceType} from "../_reference";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {LoopGroupBy} from "./loop_group_by";
import {Dynamic} from "./dynamic";

export class InlineLoopDefinition {
  /** parent is the For, which has INDEX INTO and USING KEY when they are behind FROM, TO or STEP */
  public static runSyntax(node: ExpressionNode | undefined, input: SyntaxInput, parent?: ExpressionNode): void {
    if (node === undefined) {
      return;
    }

    // the first child is the row target, a TargetField behind INTO is the index
    const first = node.getFirstChild();
    const target = first instanceof ExpressionNode
      && (first.get() instanceof Expressions.TargetField || first.get() instanceof Expressions.TargetFieldSymbol)
      ? first : undefined;
    const source = node.findDirectExpression(Expressions.Source);

    if (source && target) {
      checkParenthesizedOperand(source, input);
      const sourceType = Source.runSyntax(source, input);
      // a dynamic key name is read before the row is declared
      for (const d of [node, parent].flatMap(n => n?.findDirectExpressions(Expressions.Dynamic) ?? [])) {
        Dynamic.runSyntax(d, input);
      }
      const inGroup = node.concatTokens().toUpperCase().includes(" IN GROUP ");
      let rowType: AbstractType | undefined = inGroup ? LoopGroupBy.findMemberType(source, input) : undefined;
      if (rowType !== undefined) {
        // FOR ... IN GROUP, the members have the row type of the grouped table
      } else if (sourceType instanceof TableType) {
        rowType = sourceType.getRowType();
      } else if (sourceType instanceof VoidType) {
        rowType = sourceType;
      } else if (sourceType instanceof UnknownType) {
        const message = "Unknown type, " + sourceType.getError();
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      if (rowType === undefined
          && inGroup
          && sourceType !== undefined) {
        rowType = sourceType;
      } else if (rowType === undefined) {
        const message = "InlineLoopDefinition, not a table type";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      const message = input.scope.checkLocalName(target.getFirstToken().getStr(), rowType);
      if (message !== undefined) {
        input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
        return;
      }
      rowType = input.scope.findLocalNameType(target.getFirstToken().getStr()) ?? rowType;
      const identifier = new TypedIdentifier(target.getFirstToken(), input.filename, rowType, [IdentifierMeta.InlineDefinition]);
      input.scope.addReference(target.getFirstToken(), identifier, ReferenceType.DataWriteReference, input.filename);
      input.scope.addReference(target.getFirstToken(), identifier, ReferenceType.DataReadReference, input.filename);
      input.scope.addIdentifier(identifier);
    }

    const index = node.findExpressionAfterToken("INTO") ?? parent?.findExpressionAfterToken("INTO");
    if (index && index.get() instanceof Expressions.TargetField) {
      const message = input.scope.checkLocalName(index.getFirstToken().getStr(), IntegerType.get());
      if (message !== undefined) {
        input.issues.push(syntaxIssue(input, index.getFirstToken(), message));
        return;
      }
      const identifier = new TypedIdentifier(index.getFirstToken(), input.filename, IntegerType.get(), [IdentifierMeta.InlineDefinition]);
      input.scope.addReference(index.getFirstToken(), identifier, ReferenceType.DataWriteReference, input.filename);
      input.scope.addIdentifier(identifier);
    }

  }
}