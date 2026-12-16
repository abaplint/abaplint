import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {InlineFieldDefinition} from "./inline_field_definition";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {InlineLoopDefinition} from "./inline_loop_definition";
import {ScopeType} from "../_scope_type";
import {ComponentCond} from "./component_cond";
import {Cond} from "./cond";
import {CharacterType, HexType, IntegerType, NumericType, PackedType, TableType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {LoopGroupBy} from "./loop_group_by";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {ReferenceType} from "../_reference";
import {Let} from "./let";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

export class For {
  public static runSyntax(node: ExpressionNode | StatementNode, input: SyntaxInput): boolean {
    let scoped = false;
    const inlineLoop = node.findDirectExpressions(Expressions.InlineLoopDefinition);
    const inlineField = node.findDirectExpressions(Expressions.InlineFieldDefinition);
    const isGroups = node.findDirectTokenByText("GROUPS") !== undefined;
    const lett = node.findDirectExpression(Expressions.Let);
    const addScope = inlineLoop.length > 0
      || inlineField.length > 0
      || lett !== undefined
      || isGroups;
    if (addScope) {
      // this scope is popped in parent expressions
      input.scope.push(ScopeType.For, "FOR", node.getFirstToken().getStart(), input.filename);
      scoped = true;
    }

    for (const s of inlineLoop) {
      InlineLoopDefinition.runSyntax(s, input);
    }

    for (const f of inlineField) {
      InlineFieldDefinition.runSyntax(f, input);
    }

    const handled: (ExpressionNode | undefined)[] = [];
    if (isGroups) {
      if (this.runGroups(node, input) === false) {
        return scoped;
      }
      // the itab and the group key
      handled.push(node.findExpressionAfterToken("IN"), node.findExpressionAfterToken("BY"));
    }

    // the iteration expression, FOR i = 0 THEN i + 1
    checkParenthesizedOperand(node.findExpressionAfterToken("THEN"), input);

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      if (handled.includes(s)) {
        continue;
      }
      Source.runSyntax(s, input);
    }

    for (const s of node.findDirectExpressions(Expressions.ComponentCond)) {
      ComponentCond.runSyntax(s, input);
    }

    for (const s of node.findDirectExpressions(Expressions.Cond)) {
      Cond.runSyntax(s, input);
    }

    if (lett) {
      Let.runSyntax(lett, input, true);
    }

    return scoped;
  }

  /** FOR GROUPS [group] OF wa IN itab [INDEX INTO idx] GROUP BY key, returns false if a name cannot be declared */
  private static runGroups(node: ExpressionNode | StatementNode, input: SyntaxInput): boolean {
    const waToken = node.findExpressionAfterToken("OF")?.getFirstToken();
    const groupToken = node.findExpressionAfterToken("GROUPS")?.getFirstToken();
    const indexToken = node.findExpressionAfterToken("INTO")?.getFirstToken();

    const tableSource = node.findExpressionAfterToken("IN");
    let rowType: AbstractType = VoidType.get("ForGroups");
    if (tableSource?.get() instanceof Expressions.Source) {
      const tableType = Source.runSyntax(tableSource, input);
      if (tableType instanceof TableType) {
        rowType = tableType.getRowType();
      }
    }

    // without a group name, the work area is the group
    let group: TypedIdentifier | undefined = undefined;
    if (waToken !== undefined) {
      const message = input.scope.checkLocalName(waToken.getStr(), rowType);
      if (message !== undefined) {
        input.issues.push(syntaxIssue(input, waToken, message));
        return false;
      }
      group = new TypedIdentifier(waToken, input.filename, rowType, [IdentifierMeta.InlineDefinition]);
      input.scope.addIdentifier(group);
      input.scope.addReference(waToken, group, ReferenceType.DataWriteReference, input.filename);
    }

    const key = node.findExpressionAfterToken("BY");
    if (key?.get() instanceof Expressions.Source) {
      checkParenthesizedOperand(key, input);
    }
    const keyType = LoopGroupBy.runKey(node, input, groupToken !== undefined);

    if (groupToken !== undefined) {
      const message = input.scope.checkLocalName(groupToken.getStr(), this.isComparableKey(key, keyType) ? keyType : undefined);
      if (message !== undefined) {
        input.issues.push(syntaxIssue(input, groupToken, message));
        return false;
      }
      group = new TypedIdentifier(groupToken, input.filename, keyType, [IdentifierMeta.InlineDefinition]);
      input.scope.addIdentifier(group);
      input.scope.addReference(groupToken, group, ReferenceType.DataWriteReference, input.filename);
    }
    if (group !== undefined) {
      input.scope.setGroupMemberType(group, rowType);
    }

    // the index is not visible in the group key, so it is declared behind it
    if (indexToken !== undefined) {
      const message = input.scope.checkLocalName(indexToken.getStr(), IntegerType.get());
      if (message !== undefined) {
        input.issues.push(syntaxIssue(input, indexToken, message));
        return false;
      }
      const index = new TypedIdentifier(indexToken, input.filename, IntegerType.get(), [IdentifierMeta.InlineDefinition]);
      input.scope.addIdentifier(index);
      input.scope.addReference(indexToken, index, ReferenceType.DataWriteReference, input.filename);
    }

    return true;
  }

  /** can the type of a group be compared, when its name is reused by another expression?
   *  Structured keys are expected to be reusable with other component types. The length of a literal or of a calculated key
   *  is not expected to matter in ABAP, so types with a length are only compared for plain fields. */
  private static isComparableKey(key: ExpressionNode | undefined, type: AbstractType): boolean {
    if (!(key?.get() instanceof Expressions.Source)) {
      return false;
    }
    const hasLength = type instanceof CharacterType
      || type instanceof NumericType
      || type instanceof HexType
      || type instanceof PackedType;
    if (hasLength === false) {
      return true;
    }
    const chain = key.getChildren().length === 1 ? key.findDirectExpression(Expressions.FieldChain) : undefined;
    return chain !== undefined
      && chain.findDirectExpression(Expressions.FieldOffset) === undefined
      && chain.findDirectExpression(Expressions.FieldLength) === undefined;
  }
}
