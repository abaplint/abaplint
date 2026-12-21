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
import {Dynamic} from "./dynamic";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {ReferenceType} from "../_reference";
import {Let} from "./let";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AbstractToken} from "../../1_lexer/tokens/abstract_token";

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
      if (this.checkTwice(s, node, input) === false) {
        return scoped;
      }
      InlineLoopDefinition.runSyntax(s, input, node instanceof ExpressionNode ? node : undefined);
    }

    for (const f of inlineField) {
      InlineFieldDefinition.runSyntax(f, input);
    }

    const handled: (ExpressionNode | undefined)[] = [];
    if (isGroups) {
      if (this.runGroups(node, input) === false) {
        return scoped;
      }
      for (const d of node.findDirectExpressions(Expressions.Dynamic)) {
        Dynamic.runSyntax(d, input);
      }
      // the itab and the group key
      handled.push(this.findGroupsSource(node), node.findExpressionAfterToken("BY"));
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

  /** INDEX INTO and USING KEY are in InlineLoopDefinition in front of FROM, TO and STEP, and in the For behind them,
   *  each can be specified only once */
  private static checkTwice(loop: ExpressionNode, node: ExpressionNode | StatementNode, input: SyntaxInput): boolean {
    for (const name of ["INDEX", "USING"]) {
      const token = node.findDirectTokenByText(name);
      if (token !== undefined && loop.findDirectTokenByText(name) !== undefined) {
        input.issues.push(syntaxIssue(input, token, name + " specified twice"));
        return false;
      }
    }
    return true;
  }

  /** the itab of FOR GROUPS, or the group behind IN GROUP */
  private static findGroupsSource(node: ExpressionNode | StatementNode): ExpressionNode | undefined {
    return node.findExpressionAfterToken("IN") ?? node.findExpressionAfterToken("GROUP");
  }

  /** FOR GROUPS [group] OF wa IN [GROUP] itab [INDEX INTO idx] GROUP BY key, returns false if a name cannot be declared */
  private static runGroups(node: ExpressionNode | StatementNode, input: SyntaxInput): boolean {
    const waToken = node.findExpressionAfterToken("OF")?.getFirstToken();
    const groupToken = node.findExpressionAfterToken("GROUPS")?.getFirstToken();
    const indexToken = node.findExpressionAfterToken("INTO")?.getFirstToken();

    const tableSource = this.findGroupsSource(node);
    const inGroup = node.findExpressionAfterToken("IN") === undefined;
    let rowType: AbstractType = VoidType.get("ForGroups");
    if (tableSource?.get() instanceof Expressions.Source) {
      const tableType = Source.runSyntax(tableSource, input);
      // IN GROUP, the members have the row type of the grouped table
      const memberType = inGroup ? LoopGroupBy.findMemberType(tableSource, input) : undefined;
      if (memberType !== undefined) {
        rowType = memberType;
      } else if (tableType instanceof TableType) {
        rowType = tableType.getRowType();
      }
    }

    // without a group name, the work area is the group
    let group: TypedIdentifier | undefined = undefined;
    if (waToken !== undefined) {
      group = this.declare(waToken, rowType, rowType, input);
      if (group === undefined) {
        return false;
      }
    }

    const key = node.findExpressionAfterToken("BY");
    if (key?.get() instanceof Expressions.Source) {
      checkParenthesizedOperand(key, input);
    }
    const keyType = LoopGroupBy.runKey(node, input, groupToken !== undefined);

    if (groupToken !== undefined) {
      group = this.declare(groupToken, keyType, this.isComparableKey(key, keyType) ? keyType : undefined, input);
      if (group === undefined) {
        return false;
      }
    }
    if (group !== undefined) {
      input.scope.setGroupMemberType(group, rowType);
    }

    // the index is not visible in the group key, so it is declared behind it
    if (indexToken !== undefined && this.declare(indexToken, IntegerType.get(), IntegerType.get(), input) === undefined) {
      return false;
    }

    return true;
  }

  /** declares an inline name, undefined and an issue if the name cannot be declared, compareType is passed to
   *  checkLocalName( ) */
  private static declare(token: AbstractToken, type: AbstractType, compareType: AbstractType | undefined,
                         input: SyntaxInput): TypedIdentifier | undefined {
    const message = input.scope.checkLocalName(token.getStr(), compareType);
    if (message !== undefined) {
      input.issues.push(syntaxIssue(input, token, message));
      return undefined;
    }
    if (compareType !== undefined) {
      type = input.scope.findLocalNameType(token.getStr()) ?? type;
    }
    const id = new TypedIdentifier(token, input.filename, type, [IdentifierMeta.InlineDefinition]);
    input.scope.addIdentifier(id);
    input.scope.addReference(token, id, ReferenceType.DataWriteReference, input.filename);
    return id;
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
